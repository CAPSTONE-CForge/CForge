package com.cforge.backend.auth;

import org.junit.jupiter.api.Test;
import org.thymeleaf.spring6.SpringTemplateEngine;
import org.thymeleaf.templatemode.TemplateMode;
import org.thymeleaf.templateresolver.ClassLoaderTemplateResolver;

import static org.junit.jupiter.api.Assertions.*;

class VerificationEmailTemplateTest {
    private static final String URL = "http://localhost:5173/#/verify-email?token=AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcde";

    // Same engine type (SpEL expressions) and resolution rules as Spring Boot's Thymeleaf defaults:
    // classpath:/templates/<name>.html, HTML mode, UTF-8.
    private static SpringTemplateEngine engine() {
        ClassLoaderTemplateResolver resolver = new ClassLoaderTemplateResolver();
        resolver.setPrefix("templates/");
        resolver.setSuffix(".html");
        resolver.setTemplateMode(TemplateMode.HTML);
        resolver.setCharacterEncoding("UTF-8");
        SpringTemplateEngine engine = new SpringTemplateEngine();
        engine.setTemplateResolver(resolver);
        return engine;
    }

    @Test
    void htmlTemplateRendersTheVerifyUrl() {
        String html = VerificationService.renderHtml(engine(), URL);
        assertTrue(html.contains(URL), "rendered HTML should contain the verify link");
        assertFalse(html.contains("${verifyUrl}"), "template expression should be resolved");
    }

    @Test
    void plainTextFallbackKeepsTheLinkAndWording() {
        String text = VerificationService.plainText(URL);
        assertTrue(text.startsWith("Welcome to CForge!"));
        assertTrue(text.contains(URL));
        assertTrue(text.contains("within 24 hours"));
        assertTrue(text.endsWith("If you did not create a CForge account, you can ignore this email."));
    }
}
