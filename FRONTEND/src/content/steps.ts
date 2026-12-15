// "What to do" steps in the activity task panel. Frontend-only: the server does not send them yet; move them to the
// activity API (ActivityDTO) later. They say what to do, never how to write it: tests/steps.test.ts checks every step
// against the reference solution and the hints. Only released practice activities are listed: this file ships in the
// app bundle, so steps for a reserved verification task or an unreleased one would expose its outline (FR-WS-07).

/** Trace activities ("Predict the output") share one set per module, unless STEPS has their own. */
export const TRACE_STEPS = [
  'Start at main and read one line at a time.',
  'Follow each call into its function, then back to the line that called it.',
  'Write down each line the program prints, in order.',
]

export const POINTER_TRACE_STEPS = [
  'Start at main and read one line at a time.',
  'Keep track of each value and what each arrow points to.',
  'Write down each line the program prints, in order.',
]
export const PARAM_TRACE_STEPS = [
  'Start at main and read one line at a time.',
  'Keep track of the value in each variable, in main and in each function.',
  'Write down each line the program prints, in order.',
]
const TRACE_BY_MODULE: Record<string, string[]> = { '1.': TRACE_STEPS, '2.': PARAM_TRACE_STEPS, '3.': POINTER_TRACE_STEPS }

const RUN = 'Run the sample test, then submit.'
/** Whole programs have no sample test call. */
const PROG = 'Run it and check the output.'
const RUN_INPUT = 'Run it with the sample input and check the output.'

/** Steps by activity id: 3 or 4 short sentences, each starting with a verb. */
export const STEPS: Record<string, string[]> = {
  // 1.1 Function Declaration and Prototyping
  '1.1-E2': ['Find square, which is defined after main.', 'Above main, add one line that declares square.', 'Make the declaration match the definition: same result type, name and parameters.', RUN_INPUT],
  '1.1-E3': ['Find greet, which is defined after main.', 'Choose the pieces that declare greet with the same return type and parameter.', 'Put them in order and leave out the pieces you do not need.'],
  '1.1-M1': ['Compare the prototype line with the function definition below main.', 'Find the part of the prototype that does not match.', 'Fix only the prototype line.', 'Run it with the sample input and check that the fees print.'],
  '1.1-M2': ['Find max2 and min2, which are defined after main.', 'Above main, declare each one so main can call it.', 'Make each declaration match its definition: same result type, name and parameters.', RUN_INPUT],
  '1.1-M3': ['Read the prototype to see what the function expects.', 'Find the call in main and compare its arguments with the prototype.', 'Fix the call, not the function.', 'Run it with the sample input and check that the area prints.'],
  '1.1-H2': ['Declare fine above main and define it after main.', 'Work out the fine as the task describes, with the member discount.', RUN_INPUT],

  // 1.2 Function Definition and Implementation
  '1.2-E2': ['Keep the given first line of area as it is.', 'In the body, return width times height.', RUN],
  '1.2-E3': ['Keep the given first line as it is.', 'In the body, return the Fahrenheit value of c.', 'Make sure the result keeps its decimals.', RUN],
  '1.2-M1': ['Work out how much percent of price is.', 'Return price minus that amount.', 'Keep the decimals in the result.', RUN],
  '1.2-M2': ['Compare a, b and c to find the largest.', 'Return the largest value.', 'Check a case where two values are equal.', RUN],
  '1.2-M3': ['Find out how many digits n has.', 'Make sure 0 counts as one digit.', 'Return the count.', RUN],
  '1.2-H1': ['Give the right letter for each score range in the task.', 'Cover every score the task allows.', RUN],

  // 1.3 Function Invocation and Control Flow
  '1.3-E3': ['Find the given add function.', 'Complete perimeter so it gets its result by calling add.', 'Do not add with + inside perimeter.', RUN],
  '1.3-M1': ['Find the given add function.', 'Make total3 add a, b and c using only calls to add.', 'Give the total as the result.', RUN],
  '1.3-M2': ['Find the given max2 and min2.', 'Use them to keep the score from going below 0 or above 100.', 'Give that score as the result.', RUN],
  '1.3-M3': ['Read each function to see what it does.', 'Work out the order the steps must run in.', 'Change the order of the calls in main, not the functions.', PROG],
  '1.3-H1': ['Write subtotal and withService as the task describes.', 'Make finalBill call subtotal first, then withService.', 'Use integer division for the service charge.', RUN],

  // 1.4 Return Values and Void Functions
  '1.4-E2': ['Find the line in doubleIt that prints the value.', 'Change doubleIt so it returns the value instead.', 'Check that main gets the doubled value.', RUN],
  '1.4-E5': ['Complete showScore so it prints the score in the given format.', 'End the line with a newline.', 'Check the line matches the given format.', RUN],
  '1.4-M1': ['Make maxOf work out the larger of its two values.', 'Make the result usable in arithmetic instead of printing it.', RUN],
  '1.4-M2': ['Read each path through the function.', 'Find the path that ends without a return.', 'Make every path return 1 for allowed or 0 otherwise.', RUN],
  '1.4-M3': ['Find the call to applyFee in main.', 'See what happens to the value applyFee returns.', 'Fix main so balance gets the new value.', PROG],
  '1.4-H1': ['Go through s one character at a time.', 'Count each lowercase a, e, i, o and u.', 'Return the count.', RUN],

  // 1.5 Variable Scope and Lifetime
  '1.5-E1': ['Find each variable that has the same name in main and in the function.', 'Follow which box each line changes.', 'Type the final value of each box.'],
  '1.5-E3': ['Find the variable addBonus uses that belongs to another function.', 'Give addBonus a second parameter for the bonus.', 'Update the call in main to pass the bonus.', RUN_INPUT],
  '1.5-M1': ['Keep the last ticket number in a static local.', 'Return the next number on each call.', 'Make the first call return 1.', RUN],
  '1.5-M2': ['Find the second total declared inside the loop.', 'Make the loop add to the outer total instead.', 'Return the real sum.', RUN],
  '1.5-M3': ['Find the global total.', 'Make addSale add the amount to the total.', 'Make resetTotal set the total back to 0.', RUN],
  '1.5-H3': ['Keep the balance in a value that lasts between calls.', 'Ignore negative amounts.', 'Add the amount and return the new balance.', RUN],

  // 1.6 Basic Recursion and Base-Case Termination
  '1.6-E3': ['Find where sumTo calls itself.', 'Add a base case so sumTo of 0 returns 0.', RUN],
  '1.6-M1': ['Give the values the task sets for 0 and 1.', 'For a larger n, use the two numbers before it.', 'Make fib call itself, as the task asks.', RUN],
  '1.6-M2': ['Decide when the number is small enough to stop.', 'Make sumDigits call itself on a smaller number.', 'Do not use a loop.', RUN],
  '1.6-M3': ['Follow the function by hand for a few values of n.', 'Find why it never stops.', 'Fix the base case so it stops when n reaches 0 or below.', RUN],
  '1.6-H3': ['Give 1 when the characters from lo to hi read the same both ways, and 0 otherwise.', 'Make isPal call itself, as the task asks.', RUN],

  // 1.7 Independent Modular Program Design
  '1.7-E1': ['Write tip for 15% of the bill, with integer division.', 'Make totalWithTip use tip.', 'Make the total the bill plus the tip.', RUN],
  '1.7-E2': ['Write isEven so it gives 1 for an even number and 0 otherwise.', 'Make countEven call isEven for each element.', 'Make countEven give how many are even.', RUN],
  '1.7-E3': ['Write area for the base of the box.', 'Make volume call area, then use the height.', RUN],
  '1.7-M1': ['Write average for all the values it is given.', 'Write letter to turn an average into a grade.', 'Make report use both and print in the given format.', RUN],
  '1.7-M2': ['Write hasDigit and hasUpper so each gives 1 or 0.', 'Make strength give one point for a length of 8 or more.', 'Add the results of hasDigit and hasUpper to it.', RUN],
  '1.7-M3': ['Write energyCost for the two price bands.', 'Write tax for 12%, with integer division.', 'Make bill use energyCost and tax.', RUN],
  '1.7-H2': ['Write countUnits for how many of one unit fit in an amount.', 'Make coinsNeeded use countUnits for 100, 50, 20 and then 1.', RUN],

  // 1.8 Efficient Control-Flow and Scope Reasoning
  '1.8-E2': ['Read the function from top to bottom.', 'Find the return that ends it too soon.', 'Fix it so all the work is done before the function returns.', RUN],
  '1.8-E3': ['Find where the discount is applied.', 'Check which lines belong to the condition.', 'Fix it so the discount applies only when amount is 1000 or more.', RUN],
  '1.8-M1': ['Read how n changes in the loop.', 'Find why the loop never stops.', 'Fix it so n goes down by 1 each step.', RUN],
  '1.8-M2': ['Find which variable holds the largest value and which holds its index.', 'Check which one is returned.', 'Fix it so the index of the largest element is returned.', RUN],
  '1.8-M3': ['Find the counter in allow.', 'See why it starts again on every call.', 'Make it keep its value between calls.', RUN],
  '1.8-H5': ['Read transfer and how it uses fee.', 'Find why the balance can change when it should not.', 'Fix transfer so it follows the rule in the task.', RUN],
  // 2.1 Pass-by-Value and Copy Semantics
  '2.1-E1': ['Find each variable in main and in the function.', 'Follow which box each line changes.', 'Type the final value of each box.'],
  '2.1-E3': ['Work out 12% of price with integer division.', 'Make withTax give price plus that tax as the result.', RUN],
  '2.1-M1': ['Read levelUp and the call in main.', 'Make levelUp give the new level as its result, as the task asks.', 'Update the call so main keeps that new level.', PROG],
  '2.1-M2': ['Give lo when v is below lo.', 'Give hi when v is above hi.', 'Otherwise give v itself.', RUN],
  '2.1-H1': ['Start from 100 at level 1, as the task says.', 'Make each level need 50% more than the one before, with integer division.', RUN],

  // 2.2 Pass-by-Reference via Pointers
  '2.2-E1': ['Read what update does with its arguments.', 'Give update the address of score, as the scenario says.', 'Store what it gives back in old.', PROG],
  '2.2-E2': ['Find the counter that count points to.', 'Make like add 1 to it.', RUN],
  '2.2-M1': ['Save one of the two values first.', 'Exchange the values a and b point to.', RUN],
  '2.2-M2': ['Work out a divided by b and the remainder.', 'Store the quotient where q points and the remainder where r points.', RUN],
  '2.2-M3': ['Read what the function main calls expects.', 'Compare it with the call in main.', 'Fix the call, not the function.', PROG],
  '2.2-H1': ['Split total minutes into hours and minutes.', 'Store each part where h and m point.', RUN],

  // 2.3 const-Qualified Parameters
  '2.3-E2': ['Go through the n values without changing them.', 'Add each one to a total.', 'Give the total as the result.', RUN],
  '2.3-E3': ['Keep the const, as the task asks.', 'Work out the doubled sum in a new variable.', 'Give that sum as the result.', RUN],
  '2.3-M1': ['Look at each value in order.', 'Give the index of the first one equal to v.', 'Give -1 if v is not there.', RUN],
  '2.3-M2': ['Read what scaleAll must do to the data.', 'Fix the signature so it can change the values.', 'Double every element.', RUN],
  '2.3-M3': ['Add up the n readings without changing them.', 'Give the average, with its decimals.', RUN],
  '2.3-H1': ['Find the largest of the n values.', 'Give it as the result.', RUN],

  // 2.4 Array and String Parameters
  '2.4-E5': ['Count the characters in s up to the end of the string.', 'Do not call strlen.', 'Give the count as the result.', RUN],
  '2.4-M1': ['Go through the n prices.', 'Multiply each one by k.', RUN],
  '2.4-M2': ['Read how average counts the elements now.', 'Add the parameter n, as the task asks.', 'Use n for the count.', RUN],
  '2.4-M3': ['Go through s one character at a time.', 'Change each lowercase letter to uppercase.', RUN],
  '2.4-H2': ['Remove every v from the values, keeping the others in order.', 'Give the new count as the result.', RUN],

  // 2.5 Struct Parameters
  '2.5-E1': ['Find each struct in main and in the function.', 'Follow which box each line changes.', 'Type the final value of each box.'],
  '2.5-E3': ['Read the width and the height of the rectangle.', 'Give width times height as the result.', RUN],
  '2.5-M1': ['Read how the tests call heal.', 'Change heal so it takes a pointer, as the task asks.', 'Update the body so it adds to the hero’s hp.', RUN],
  '2.5-M2': ['Work out the middle x and the middle y, with integer division.', 'Give a new Point with those values.', RUN],
  '2.5-M3': ['Work out the raise from pct, with integer math.', 'Add it to the employee’s salary.', RUN],
  '2.5-H2': ['Give the item with the lower price.', 'Give the first one on a tie.', RUN],

  // 2.6 Function Pointers as Parameters
  '2.6-E2': ['Choose the pieces that call f with v.', 'Give what f gives back as the result of apply.', 'Put the pieces in order and leave out the extras.'],
  '2.6-E3': ['Find the two numbers main reads.', 'Call calc with them, first with add and then with sub.', PROG],
  '2.6-M1': ['Start with init.', 'Combine it with each value in turn, using f.', 'Give the final value as the result.', RUN],
  '2.6-M2': ['Go through the n values.', 'Replace each one with what f gives for it.', RUN],
  '2.6-M3': ['Read what apply expects.', 'Compare it with what main passes now.', 'Fix the call so it prints 9 then 16.', PROG],
  '2.6-H1': ['Give the index of the first value that passes pred, or -1.', 'Write isEven for the tests, as the task asks.', RUN],

  // 2.7 Parameter Strategy Selection
  '2.7-E1': ['Read how the sample call uses largest.', 'Choose the parameter and result types that fit that use.', 'Make largest give the larger of a and b.', RUN],
  '2.7-E2': ['Read the sample call to addOne.', 'Choose a parameter that fits that call.', 'Make the caller’s count go up by 1.', RUN],
  '2.7-E3': ['Read the sample call to total.', 'Choose the safest parameter for read-only data, as the task asks.', 'Give the total of the n values.', RUN],
  '2.7-M1': ['Read the sample call to stats.', 'Give back the min and max through pointers, as the task asks.', 'Give the average as the result, with its decimals.', RUN],
  '2.7-M2': ['Read the sample call to updateBest.', 'Choose parameters that fit that call.', 'Change best only when the new score is higher.', RUN],
  '2.7-M3': ['Read the sample call to lowerInPlace.', 'Choose a parameter that fits a char array.', 'Change each capital letter in it to lowercase.', RUN],
  '2.7-H2': ['Design parseTime to fit the sample call.', 'Give 1 with the hours and minutes for a good time, and 0 for a bad format.', RUN],

  // 2.8 Debugging Parameter Mismatches
  '2.8-E1': ['Read what triple expects.', 'Compare it with the call in main.', 'Fix the call, not the function.', PROG],
  '2.8-E2': ['Read what square expects.', 'Compare it with the call in main.', 'Fix the call so it passes the value.', PROG],
  '2.8-E3': ['Read what the helper expects.', 'Compare it with what report holds.', 'Fix the call inside report.', RUN],
  '2.8-M1': ['Read how the tests call addInterest.', 'Fix the signature to fit that call.', 'Make the body add 5% to the caller’s balance, with integer division.', RUN],
  '2.8-M2': ['Read what the function main calls expects.', 'Compare it with the call in main.', 'Fix the call in main.', PROG],
  '2.8-M3': ['Read how the tests call pointAt.', 'Fix the signature to fit that call.', 'Make the body re-aim the caller’s pointer, as the scenario says.', RUN],
  '2.8-H1': ['Find the wrong call, the wrong signature and the lost result.', 'Fix them so it prints the line the task gives.', PROG],

  // 3.1 Pointer Declaration, Initialization, and Dereferencing
  '3.1-E1': ['Find each variable and which address is stored where.', 'Follow which box each line changes.', 'Type the final value of each box.'],
  '3.1-E3': ['Find the value p points to.', 'Complete reset so that value becomes 0.', RUN],
  '3.1-M1': ['Find the value p points to.', 'Make addTo increase that value by amount.', RUN],
  '3.1-M2': ['Read the assignment inside setMax.', 'Check whether it changes the pointer or the value it points to.', 'Fix it so the caller’s value changes.', RUN],
  '3.1-M3': ['Find where p is first used.', 'Make p point at temp before that line.', PROG],
  '3.1-H4': ['Look at the character c points to.', 'Check whether it is a lowercase letter.', 'If so, change it to uppercase in place.', RUN],

  // 3.2 Pointer Arithmetic and Array Traversal
  '3.2-E1': ['Find the array and the pointer that moves through it.', 'Follow which element each line changes.', 'Type the final value of each box.'],
  '3.2-E3': ['Go through the values with pointer arithmetic, as the task asks.', 'Add up each value you reach.', 'Give the sum as the result.', RUN],
  '3.2-M1': ['Go through the values with pointer arithmetic.', 'Keep the largest value seen so far.', 'Give the largest as the result.', RUN],
  '3.2-M2': ['Move a pointer over every element.', 'Set each one to v.', RUN],
  '3.2-M3': ['Read the loop condition.', 'Find the step where it goes one past the end.', 'Fix the condition so it stops at the last element.', RUN],
  '3.2-H3': ['Move a pointer to the end of s.', 'Use pointer subtraction to get the length.', 'Do not use strlen.', RUN],

  // 3.3 Dynamic Memory Allocation and Deallocation
  '3.3-E2': ['Choose the pieces that ask for a block big enough for n ints.', 'Use sizeof for the size, as the task asks.', 'Put the pieces in order and leave out the extras.'],
  '3.3-E3': ['Find the block the program allocates.', 'Find where it stops being used.', 'Add the missing free there.', PROG],
  '3.3-M1': ['Work out how many values a to b holds.', 'Allocate a heap block of that size.', 'Fill it with a, then each next number up to b.', 'Give the block as the result.'],
  '3.3-M2': ['Find the length of s.', 'Allocate a new block big enough to hold the copy.', 'Copy s into the new block and return it.', RUN],
  '3.3-M3': ['Read the malloc call.', 'Check whether its size counts bytes or elements.', 'Fix the size so the block holds every element.', RUN],
  '3.3-H2': ['Allocate a heap block for the even values.', 'Copy the even values in order.', 'Store how many there are in outCount, then return the block.', RUN],

  // 3.4 Double Pointers and Multi-Level Indirection
  '3.4-E1': ['Find each box and the arrows between them.', 'Follow which box each line changes, going through both arrows.', 'Type the final value of each box.'],
  '3.4-E3': ['Find the caller’s pointer through pp.', 'Make it point at target.', RUN],
  '3.4-M1': ['Allocate room for one int.', 'Store v in it.', 'Give the new block to the caller through out.', RUN],
  '3.4-M2': ['Read how the tests call clear.', 'Change the parameter so the function can reach the caller’s pointer.', 'Update the body so it clears the caller’s pointer.', RUN],
  '3.4-M3': ['Swap the caller’s two pointers through a and b.', 'Check that each caller’s pointer now points where the other did.', RUN],
  '3.4-H3': ['Check whether best refers to NULL.', 'Compare the value candidate points to with the current best value.', 'Make best point to candidate when it is NULL or the new value is larger.', RUN],

  // 3.5 Debugging Memory Faults and Invalid Dereferences
  '3.5-E1': ['Start at main and read one line at a time.', 'Find the line where the program stops working.', 'Write down only the lines printed before that.'],
  '3.5-E2': ['Start at main and read one line at a time.', 'Find the line that uses memory after it is freed.', 'Write down only the lines printed before the error.'],
  '3.5-E3': ['Check whether p is NULL.', 'Print none in that case.', 'Otherwise print the value p points to.', RUN],
  '3.5-M1': ['Find where makeCounter keeps start now.', 'Move it into heap memory instead.', 'Return that heap memory, as the task asks.', RUN],
  '3.5-M2': ['Count the characters in hello, plus the end marker.', 'Fix the buffer size so they all fit.', PROG],
  '3.5-M3': ['Find the block allocated inside the loop.', 'Free it before the next round.', 'Check that the sum stays the same.', RUN],
  '3.5-H5': ['Return 0.0 if a is NULL or n is 0 or less.', 'Otherwise add up the values.', 'Return the average, with its decimals.', RUN],

  // 3.6 Independent Pointer and Memory Management
  '3.6-E1': ['Copy the values into a heap block.', 'Add them up with a moving pointer.', 'Free the block, then return the sum.', RUN],
  '3.6-E2': ['Allocate a heap block for n values.', 'Store each value of a times 2 in it.', 'Give the new block as the result.', RUN],
  '3.6-E3': ['Allocate a heap block for n values.', 'Move a pointer through it and store 1 to n.', 'Give the block as the result.', RUN],
  '3.6-M1': ['Allocate a heap block for n results.', 'Make each result the sum of the values up to that position.', 'Give the block as the result.', RUN],
  '3.6-M2': ['Allocate a heap block for n values.', 'Use two pointers: one moving forward and one moving back.', 'Copy the values in reverse order into the new block.', RUN],
  '3.6-M3': ['Allocate a new block big enough for the full name.', 'Copy first, then a space, then last.', 'Give the new string as the result.', RUN],
  '3.6-H3': ['Allocate one block for rows times cols ints.', 'Set each cell as the task describes.', 'Add up the cells, free the block, then return the sum.', RUN],

  // 3.7 Transferable Memory-Model Reasoning
  '3.7-E2': ['Find memory that stays valid after the function returns.', 'Store v in it.', 'Give that memory as the result.', RUN],
  '3.7-E3': ['Start at position s with pointer arithmetic.', 'Add up the next k values.', 'Give the sum as the result.', RUN],
  '3.7-E4': ['Find the middle position, n divided by 2.', 'Give a pointer to the element there.', RUN],
  '3.7-M1': ['Use realloc to make the block one larger.', 'Put job in the new last slot.', 'Give the new block as the result.', RUN],
  '3.7-M2': ['Save the last value.', 'Move every other value one place to the right.', 'Put the saved value first.', RUN],
  '3.7-M3': ['Return 0 when s is NULL.', 'Walk through s with a pointer and measure each word.', 'Return the length of the longest word.', RUN],
  '3.7-H3': ['Check each pair with i before j.', 'Stop at the first pair that adds up to target.', 'Store their indexes and return 1, or return 0 if there is none.', RUN],
}

/** The steps for one activity, or none. */
export const stepsFor = (id: string, kind: string): string[] | undefined => STEPS[id] ?? (kind === 'trace' ? TRACE_BY_MODULE[id.slice(0, 2)] : undefined)
