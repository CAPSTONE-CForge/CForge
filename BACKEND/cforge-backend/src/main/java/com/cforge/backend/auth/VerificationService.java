package com.cforge.backend.auth;

import com.cforge.backend.api.ApiFailure;
import com.cforge.backend.api.RequestValues;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.MailException;
import org.springframework.mail.MailSendException;
import jakarta.mail.MessagingException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import jakarta.mail.internet.MimeMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.thymeleaf.ITemplateEngine;
import org.thymeleaf.context.Context;
import org.thymeleaf.exceptions.TemplateEngineException;

import java.io.UnsupportedEncodingException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;
import java.util.UUID;

@Service
public class VerificationService {
    private static final Logger log = LoggerFactory.getLogger(VerificationService.class);
    static final String SUBJECT = "Verify your CForge email";
    static final String FROM_NAME = "CForge";
    static final String TEMPLATE = "verify-email";
    static final String RESET_SUBJECT = "Reset your CForge password";
    static final String RESET_TEMPLATE = "reset-password";
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final JavaMailSender mail;
    private final ITemplateEngine templates;
    private final String from;
    private final String frontend;
    private final SecureRandom random = new SecureRandom();

    public VerificationService(JdbcTemplate db, ObjectMapper json, JavaMailSender mail,
                               ITemplateEngine templates,
                               @Value("${cforge.verification.from}") String from,
                               @Value("${cforge.verification.frontend-url}") String frontend,
                               @Value("${cforge.verification.allow-private-http:false}") boolean allowPrivateHttp) {
        this.db = db;
        this.json = json;
        this.mail = mail;
        this.templates = templates;
        this.from = from;
        this.frontend = checkLinkBase(frontend, allowPrivateHttp);
    }

    /**
     * The base of the links mailed to students. HTTPS, or plain http on this computer only (localhost). With
     * `allowPrivateHttp` (CFORGE_ALLOW_PRIVATE_HTTP_LINKS=true, off by default) plain http is also accepted for a private
     * IPv4 address (10.x, 172.16-31.x, 192.168.x), so a phone on the same Wi-Fi can open the link during a manual test of
     * the isolated stack (Phase 6, PHASE6_BUG_FIXES.md B6-20). Never set it for a deployment: host names and public
     * addresses still need HTTPS.
     */
    static String checkLinkBase(String frontend, boolean allowPrivateHttp) {
        URI uri = URI.create(frontend);
        if (!("http".equals(uri.getScheme()) || "https".equals(uri.getScheme()))
                || uri.getHost() == null || uri.getFragment() != null || uri.getQuery() != null
                || uri.getUserInfo() != null) {
            throw new IllegalArgumentException("Configure a valid CFORGE_FRONTEND_URL without query or fragment.");
        }
        boolean local = java.util.Set.of("localhost", "127.0.0.1", "[::1]").contains(uri.getHost());
        if ("http".equals(uri.getScheme()) && !local && !(allowPrivateHttp && privateIpv4(uri.getHost()))) {
            throw new IllegalArgumentException("Use HTTPS for non-local verification URLs.");
        }
        return frontend.replaceAll("/+$", "");
    }

    static boolean privateIpv4(String host) {
        var m = java.util.regex.Pattern.compile("^(\\d{1,3})\\.(\\d{1,3})\\.(\\d{1,3})\\.(\\d{1,3})$").matcher(host);
        if (!m.matches()) return false;
        int[] o = new int[4];
        for (int i = 0; i < 4; i++) {
            o[i] = Integer.parseInt(m.group(i + 1));
            if (o[i] > 255) return false;
        }
        return o[0] == 10 || (o[0] == 172 && o[1] >= 16 && o[1] <= 31) || (o[0] == 192 && o[1] == 168);
    }

    static String normalizeEmail(JsonNode input) {
        String email = RequestValues.text(input, "email", 254).trim().toLowerCase(Locale.ROOT);
        if (!email.matches("^[a-z0-9.!#$%&'*+/=?^_\u0060{|}~-]+@[a-z0-9-]+(?:\\.[a-z0-9-]+)+$")) {
            throw ApiFailure.validation("Enter a valid email address.");
        }
        return email;
    }

    static String digest(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(token.getBytes(StandardCharsets.US_ASCII)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private record Account(String email, boolean verified) {}
    private record Link(String email, Timestamp expires, Timestamp used, Timestamp invalidated) {}

    private Account lockedAccount(UUID student) {
        var rows = db.query("select email,email_verified from app.students where id=? for update",
                (r,n) -> new Account(r.getString("email"), r.getBoolean("email_verified")), student);
        if (rows.isEmpty()) throw ApiFailure.unauthorized();
        return rows.get(0);
    }

    private void rateLimit(UUID student, boolean cooldown) {
        var result = db.queryForMap("""
                select count(*) as total, min(sent_at) as oldest, max(sent_at) as newest
                from app.email_verifications
                where student_id=? and sent_at > now() - interval '1 hour'
                """, student);
        long wait = 0;
        Instant now = Instant.now();
        // Read timestamps using typed JDBC queries to avoid driver-dependent temporal types.
        if (((Number) result.get("total")).longValue() >= 5) {
            Timestamp oldest = db.queryForObject("""
                    select min(sent_at) from app.email_verifications
                    where student_id=? and sent_at > now() - interval '1 hour'
                    """, Timestamp.class, student);
            if (oldest != null) wait = Math.max(wait, oldest.toInstant().plusSeconds(3600).getEpochSecond() - now.getEpochSecond() + 1);
        }
        if (cooldown) {
            Timestamp newest = db.queryForObject("select max(sent_at) from app.email_verifications where student_id=?", Timestamp.class, student);
            if (newest != null) wait = Math.max(wait, newest.toInstant().plusSeconds(60).getEpochSecond() - now.getEpochSecond() + 1);
        }
        if (wait > 0) throw new ApiFailure(429, "RATE_LIMITED", "Please wait before requesting another verification email.",
                json.createObjectNode().put("retryAfterSec", wait));
    }

    // Called within the registration transaction.
    public void issueInitial(UUID student, String email) {
        send(student, email);
    }

    private void send(UUID student, String email) {
        if (from.isBlank()) throw new ApiFailure(500, "INTERNAL", "Email delivery is not configured. Contact the administrator.");
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        db.update("""
                update app.email_verifications set invalidated_at=now()
                where student_id=? and used_at is null and invalidated_at is null
                """, student);
        db.update("""
                insert into app.email_verifications(token_hash,student_id,email,expires_at)
                values (?,?,?,now() + interval '24 hours')
                """, digest(token), student, email);

        String verifyUrl = frontend + "/#/verify-email?token=" + token;
        String html;
        try {
            html = renderHtml(templates, verifyUrl);
        } catch (TemplateEngineException e) {
            // Log only the exception class; never log the link.
            log.error("Verification email template failed to render: {}", e.getClass().getSimpleName());
            throw new ApiFailure(500, "INTERNAL", "Could not send the verification email. Please try again later.");
        }
        try {
            MimeMessage message = mail.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(from, FROM_NAME);
            helper.setTo(email);
            helper.setSubject(SUBJECT);
            helper.setText(plainText(verifyUrl), html);
            mail.send(message);
        } catch (MailException | MessagingException | UnsupportedEncodingException e) {
            // Log only exception classes and SMTP status codes; never log addresses, credentials, or links.
            log.warn("Verification email delivery failed: {}", mailFailureSummary(e));
            // Roll back the pending change if the provider rejects the send. Never log the token.
            throw new ApiFailure(500, "INTERNAL", "Could not send the verification email. Please try again later.");
        }
    }

    static String renderHtml(ITemplateEngine templates, String verifyUrl) {
        Context context = new Context(Locale.ENGLISH);
        context.setVariable("verifyUrl", verifyUrl);
        return templates.process(TEMPLATE, context);
    }

    static String plainText(String verifyUrl) {
        return "Welcome to CForge!\n\nVerify your email address using this link within 24 hours:\n"
                + verifyUrl
                + "\n\nIf you did not create a CForge account, you can ignore this email.";
    }

    // Callers catch MailException; never log the token.
    void sendResetEmail(String email, String token) {
        if (from.isBlank()) throw new MailSendException("Email delivery is not configured.");
        String resetUrl = frontend + "/#/reset-password?token=" + token;
        String html;
        try {
            html = renderResetHtml(templates, resetUrl);
        } catch (TemplateEngineException e) {
            // Log only the exception class; never log the link.
            log.error("Password reset email template failed to render: {}", e.getClass().getSimpleName());
            throw new MailSendException("Password reset email template failed to render.");
        }
        try {
            MimeMessage message = mail.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(from, FROM_NAME);
            helper.setTo(email);
            helper.setSubject(RESET_SUBJECT);
            helper.setText(resetPlainText(resetUrl), html);
            mail.send(message);
        } catch (MessagingException | UnsupportedEncodingException e) {
            throw new MailSendException("Could not build the password reset email.", e);
        }
    }

    static String renderResetHtml(ITemplateEngine templates, String resetUrl) {
        Context context = new Context(Locale.ENGLISH);
        context.setVariable("resetUrl", resetUrl);
        return templates.process(RESET_TEMPLATE, context);
    }

    static String resetPlainText(String resetUrl) {
        return "Reset your CForge password\n\nChoose a new password using this link within 1 hour (it works only once):\n"
                + resetUrl
                + "\n\nAfter you change your password, CForge signs you out on every device."
                + "\n\nIf you did not ask to reset your password, you can ignore this email. Your password stays the same.";
    }

    static String mailFailureSummary(Throwable error) {
        var pending = new java.util.ArrayDeque<Throwable>();
        var visited = java.util.Collections.newSetFromMap(new java.util.IdentityHashMap<Throwable, Boolean>());
        var classes = new java.util.LinkedHashSet<String>();
        var codes = new java.util.LinkedHashSet<String>();
        var smtpCode = java.util.regex.Pattern.compile("(?m)(?:^|\\s)([45]\\d{2})(?=[ -]|$)");
        pending.add(error);
        while (!pending.isEmpty() && visited.size() < 40) {
            Throwable current = pending.removeFirst();
            if (!visited.add(current)) continue;
            classes.add(current.getClass().getSimpleName());
            if (current.getMessage() != null) {
                var matcher = smtpCode.matcher(current.getMessage());
                while (matcher.find()) codes.add(matcher.group(1));
            }
            if (current.getCause() != null) pending.add(current.getCause());
            if (current instanceof MessagingException messaging && messaging.getNextException() != null) {
                pending.add(messaging.getNextException());
            }
            if (current instanceof MailSendException send) {
                for (Exception nested : send.getMessageExceptions()) {
                    if (nested != null) pending.add(nested);
                }
            }
        }
        return "types=" + classes + ", smtpCodes=" + codes;
    }

    @Transactional
    public void resend(UUID student, JsonNode input) {
        Account account = lockedAccount(student);
        String requested = normalizeEmail(input);
        if (!account.email().equals(requested)) throw new ApiFailure(403, "FORBIDDEN", "Use your current account email.");
        if (account.verified()) return;
        rateLimit(student, true);
        send(student, account.email());
    }

    @Transactional
    public void changeEmail(UUID student, JsonNode input) {
        Account account = lockedAccount(student);
        if (account.verified()) throw new ApiFailure(409, "ALREADY_VERIFIED", "Your email is already verified.");
        String email = normalizeEmail(input);
        rateLimit(student, account.email().equals(email));
        try {
            db.update("update app.students set email=? where id=?", email, student);
        } catch (DuplicateKeyException e) {
            throw new ApiFailure(409, "EMAIL_IN_USE", "That email address is already in use.");
        }
        send(student, email);
    }

    public ObjectNode status(UUID student) {
        Boolean verified = db.queryForObject("select email_verified from app.students where id=?", Boolean.class, student);
        return json.createObjectNode().put("verified", Boolean.TRUE.equals(verified));
    }

    private ApiFailure invalid() {
        return new ApiFailure(400, "BAD_REQUEST", "This verification link is invalid.");
    }

    @Transactional
    public UUID verify(JsonNode input) {
        JsonNode value = input.path("token");
        if (!value.isTextual() || !value.asText().matches("^[A-Za-z0-9_-]{43}$")) throw invalid();
        String hash = digest(value.asText());
        var ids = db.query("select student_id from app.email_verifications where token_hash=?",
                (r,n) -> r.getObject("student_id", UUID.class), hash);
        if (ids.isEmpty()) throw invalid();
        UUID student = ids.get(0);
        Account account = lockedAccount(student);
        var links = db.query("""
                select email,expires_at,used_at,invalidated_at from app.email_verifications where token_hash=?
                """, (r,n) -> new Link(r.getString("email"), r.getTimestamp("expires_at"),
                r.getTimestamp("used_at"), r.getTimestamp("invalidated_at")), hash);
        if (links.isEmpty()) throw invalid();
        Link link = links.get(0);
        if (link.used() != null) throw new ApiFailure(409, "ALREADY_VERIFIED", "Your email is already verified.");
        if (link.invalidated() != null || !link.email().equals(account.email())) throw invalid();
        if (account.verified()) throw new ApiFailure(409, "ALREADY_VERIFIED", "Your email is already verified.");
        if (!link.expires().toInstant().isAfter(Instant.now())) throw new ApiFailure(410, "BAD_REQUEST", "This verification link has expired.");
        db.update("update app.students set email_verified=true where id=?", student);
        db.update("update app.email_verifications set used_at=now() where token_hash=?", hash);
        return student;
    }
}
