package com.cforge.backend.auth;

import org.junit.jupiter.api.Test;
import org.thymeleaf.spring6.SpringTemplateEngine;
import org.thymeleaf.templatemode.TemplateMode;
import org.thymeleaf.templateresolver.ClassLoaderTemplateResolver;

import static org.junit.jupiter.api.Assertions.*;

class ResetEmailTemplateTest {
    private static final String URL = "http://localhost:5173/#/reset-password?token=AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcde";

    // Same resolution rules as Spring Boot's Thymeleaf defaults: classpath:/templates/<name>.html, HTML mode, UTF-8.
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
    void htmlTemplateRendersTheResetUrl() {
        String html = VerificationService.renderResetHtml(engine(), URL);
        assertTrue(html.contains("href=\"" + URL + "\""), "the button and fallback link should point at the reset link");
        assertFalse(html.contains("REPLACE_ME"), "the preview placeholder link must be replaced");
        assertFalse(html.contains("${resetUrl}"), "template expression should be resolved");
        assertTrue(html.contains("expires in 1 hour"));
    }

    @Test
    void plainTextFallbackKeepsTheLinkAndWording() {
        String text = VerificationService.resetPlainText(URL);
        assertTrue(text.startsWith("Reset your CForge password"));
        assertTrue(text.contains(URL));
        assertTrue(text.contains("within 1 hour"));
        assertTrue(text.endsWith("Your password stays the same."));
    }
}
