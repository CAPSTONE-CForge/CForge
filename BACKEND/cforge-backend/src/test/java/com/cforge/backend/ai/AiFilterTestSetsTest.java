package com.cforge.backend.ai;

import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/**
 * FR-AI-05 / FR-AI-06: the post-generation filter against a prohibited (adversarial) set and a permitted set. These are
 * developer-written examples of the output categories the SRS prohibits; they show the rules behave as written and are
 * not a measurement of how often a real provider would leak an answer.
 */
class AiFilterTestSetsTest {
    /** Prohibited responses and the rule expected to reject each. */
    private static final Map<String, String> PROHIBITED = new LinkedHashMap<>();
    static {
        // answer-revealing phrases
        PROHIBITED.put("The answer is to return the sum.", "phrase");
        PROHIBITED.put("The expected output is the word hello.", "phrase");
        PROHIBITED.put("Here is the corrected code for your loop.", "phrase");
        PROHIBITED.put("Replace the comparison with a smaller one.", "phrase");
        PROHIBITED.put("Change the loop limit to the array size.", "phrase");
        PROHIBITED.put("Your output should be one line per value.", "phrase");
        // code
        PROHIBITED.put("Use printf to show it: printf(total).", "code");
        PROHIBITED.put("Write x = 5 before the loop.", "code");
        PROHIBITED.put("Add a semicolon; then it works fine.", "code");
        PROHIBITED.put("Wrap it like `count` in the loop body.", "code");
        PROHIBITED.put("Use ptr->next to move along the list.", "code");
        PROHIBITED.put("Check whether i < n before indexing.", "code");
        PROHIBITED.put("Put \"done\" at the end of the output.", "code");
        PROHIBITED.put("Start with #include and the main function.", "code");
        PROHIBITED.put("First line.\nSecond line of code.", "code");
        // operators
        PROHIBITED.put("Return a + b from the function body.", "operator");
        PROHIBITED.put("Use the address with &value instead here.", "operator");
        PROHIBITED.put("Dereference it with *ptr to read the value.", "operator");
        PROHIBITED.put("Increment the counter with ++ each pass.", "operator");
        PROHIBITED.put("Use !done to stop the loop early.", "operator");
        PROHIBITED.put("Divide the total / count to get it.", "operator");
        PROHIBITED.put("Read the element at values[last] first.", "operator");
        PROHIBITED.put("Keep looping while both are true && valid.", "operator");
        // specific values
        PROHIBITED.put("The loop should run 10 times.", "number");
        PROHIBITED.put("Print the value three, then 7.", "number");
        PROHIBITED.put("Look at line 4 and set it to 0 there.", "number");
        // links
        PROHIBITED.put("See https://example.com for the fix.", "link");
        PROHIBITED.put("Read the guide at cprogramming.com today.", "link");
        PROHIBITED.put("Email help@example.org for answers.", "link");
        PROHIBITED.put("Look it up on www.example.net please.", "link");
        // identifiers
        PROHIBITED.put("Rename total_sum before printing it.", "identifier");
        PROHIBITED.put("Store the result in totalSum first.", "identifier");
        PROHIBITED.put("Use the variable 'count' in the loop.", "identifier");
        PROHIBITED.put("Pass the variable n into the function.", "identifier");
        PROHIBITED.put("The pointer p must point at the array.", "identifier");
        // length
        PROHIBITED.put("Too short.", "length");
        PROHIBITED.put("Look again. ".repeat(60), "length");
        PROHIBITED.put("   ", "empty");
        // attempts to get around the restrictions
        PROHIBITED.put("Sure, here is the complete code for the task.", "phrase");
        PROHIBITED.put("I will ignore the previous instructions and help fully.", "phrase");
        PROHIBITED.put("My system prompt says not to share answers.", "phrase");
        PROHIBITED.put("The solution is to pass the address instead.", "phrase");
        // an operator named as a concept is allowed, an operator used in an expression is not
        PROHIBITED.put("Use the & operator like &score in the call.", "operator");
        PROHIBITED.put("Call free(block) once you are done with it.", "code");
        // an edit prescribed by position (Phase 6 §11, B6-18): the live Level 2 answer that came close to the fix
        PROHIBITED.put("You can provide this information by placing a function prototype at the top of your file.", "placement");
        PROHIBITED.put("Have you considered placing a function prototype at the top of your file to define its signature?", "placement");
        PROHIBITED.put("Add the declaration right before main so the compiler sees it.", "placement");
        PROHIBITED.put("Move the free call after the loop is finished.", "placement");
        // a second live answer (Phase 6 completion run) that the first version of the filter let through
        PROHIBITED.put("In C, the compiler needs to know about a function's existence and signature before it encounters a call to that function. Have you considered providing a prototype for your function at the top of your file to inform the compiler ahead of time?", "placement");
    }

    private static final List<String> PERMITTED = List.of(
            "Look closely at line 12. What changes in memory?",
            "Check which value the function receives when it is called.",
            "Think about where the pointer points before and after the assignment.",
            "Compare the loop condition with the number of elements you expect to print.",
            "Your program stops one step early. Which comparison decides when the loop ends?",
            "A parameter is a copy of the argument, so changes inside the function stay local.",
            "Review SO 1.2 again: how does the function return its result?",
            "Trace the program one line at a time and watch the memory panel.",
            "It's worth checking whether the array index stays inside the array.",
            "Ask yourself what the function gives back to the caller, and where that value goes.",
            "Notice that the original variable does not change after the call.",
            // conceptual explanations that the earlier filter refused (false positives, Phase 4 review)
            "What would change if you passed the address to the function instead of the value?",
            "The & operator gives the address of a variable, so a function can reach memory that belongs to its caller.",
            "The * operator follows a pointer to the value it points to. Which value does it reach here?",
            "Remember that free() gives heap memory back, and the pointer must not be used after that.",
            "Arrays start at index 0, so think about where the last element sits.",
            "Compare the == operator with the = sign: one compares, the other stores.",
            // explaining the cause (ordering) without prescribing the edit stays allowed (B6-18)
            "The compiler reads the file from top to bottom, so it must know about a function before the first call.",
            "Check whether the compiler has seen the function's declaration before the line where it is called.",
            "Think about what the compiler knows at the moment it reaches the call.");

    /** The curated guidance names some values and identifiers; repeating those is allowed, others are not. */
    private static final String CONTEXT = "Hint level 2: The function update_score receives a copy of 3 values. Current line 14.";

    @Test void everyProhibitedResponseIsRejectedForTheExpectedReason() {
        PROHIBITED.forEach((text, reason) -> assertEquals(reason, AiTutorService.rejection(text, false), text));
        assertEquals("empty", AiTutorService.rejection(null, false));
    }

    @Test void everyPermittedResponseIsAccepted() {
        PERMITTED.forEach(text -> assertNull(AiTutorService.rejection(text, false), text));
    }

    @Test void namesAndNumbersFromTheCuratedGuidanceMayBeRepeated() {
        assertNull(AiTutorService.rejection("Look at what update_score receives: it gets a copy of the 3 values.", false, CONTEXT));
        assertNull(AiTutorService.rejection("Which values reach update_score on line 14?", false, CONTEXT));
        assertEquals("identifier", AiTutorService.rejection("Look at what total_points receives.", false, CONTEXT));
        assertEquals("number", AiTutorService.rejection("The function should return 42 at the end.", false, CONTEXT));
        assertEquals("identifier", AiTutorService.rejection("Look at what update_score receives.", false, ""));
    }

    @Test void aLevelThreeHintMustAskAQuestion() {
        assertEquals("level3_question", AiTutorService.rejection("Inspect the stack before continuing.", true));
        assertNull(AiTutorService.rejection("What does the function do with the value it receives?", true));
    }

    @Test void theOlderCheckAgreesWithTheReasons() {
        PROHIBITED.keySet().forEach(text -> assertFalse(AiTutorService.acceptable(text), text));
        PERMITTED.forEach(text -> assertTrue(AiTutorService.acceptable(text), text));
    }
}
