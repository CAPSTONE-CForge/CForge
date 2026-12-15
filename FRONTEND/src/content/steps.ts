// "What to do" steps in the activity task panel. Frontend-only: the server does not send them yet; move them to the
// activity API (ActivityDTO) later. They say what to do, never how to write it: tests/steps.test.ts checks every step
// against the reference solution and the hints.

/** Every Functions trace activity ("Predict the output") shares these, unless STEPS has its own. */
export const TRACE_STEPS = [
  'Start at main and read one line at a time.',
  'Follow each call into its function, then back to the line that called it.',
  'Write down each line the program prints, in order.',
]

const RUN = 'Run the sample test, then submit.'
const RUN_INPUT = 'Run it with the sample input and check the output.'

/** Steps by activity id: 3 or 4 short sentences, each starting with a verb. */
export const STEPS: Record<string, string[]> = {
  // 1.1 Function Declaration and Prototyping
  '1.1-E2': ['Find square, which is defined after main.', 'Above main, add one line that declares square.', 'Make the declaration match the definition: same result type, name and parameters.', RUN_INPUT],
  '1.1-E3': ['Find greet, which is defined after main.', 'Choose the pieces that declare greet with the same return type and parameter.', 'Put them in order and leave out the pieces you do not need.'],
  '1.1-E5': ['Find average, which is defined after main.', 'Choose the pieces that declare average with the same result type and parameters.', 'Put them in order and leave out the pieces you do not need.'],
  '1.1-M1': ['Compare the prototype line with the function definition below main.', 'Find the part of the prototype that does not match.', 'Fix only the prototype line.', 'Run it with the sample input and check that the fees print.'],
  '1.1-M2': ['Find max2 and min2, which are defined after main.', 'Above main, declare each one so main can call it.', 'Make each declaration match its definition: same result type, name and parameters.', RUN_INPUT],
  '1.1-M3': ['Read the prototype to see what the function expects.', 'Find the call in main and compare its arguments with the prototype.', 'Fix the call, not the function.', 'Run it with the sample input and check that the area prints.'],
  '1.1-M4': ['Declare isEven above main.', 'Define isEven after main, with the same return type, name and parameter.', 'Return 1 for an even number and 0 for an odd one.', RUN_INPUT],
  '1.1-M5': ['Read the first line of the definition and find what is missing.', 'Check that the prototype, if there is one, says the same.', 'Fix the definition so the program compiles.', 'Run it with the sample input and check each cube.'],
  '1.1-H1': ['Declare toFahrenheit and printTemp above main.', 'Define both after main, matching their declarations.', 'Make printTemp call toFahrenheit instead of repeating the formula.', 'Run it with the sample input and check the format and the decimals.'],
  '1.1-H2': ['Declare fine above main and define it after main.', 'Handle a book that is not late first.', 'Then work out the fee per day and the member discount.', RUN_INPUT],
  '1.1-H3': ['Declare all three helpers above main.', 'Define subtotal and discount as the task describes.', 'Make total use both of them.', 'Run it with the sample input and check each total.'],
  '1.1-H4': ['Declare letter and banner above main.', 'Define letter so each score range gives its letter.', 'Make banner use letter to print the name and the grade.', 'Run it with the sample input and check the format.'],
  '1.1-H5': ['Declare overLimit and report above main.', 'Define overLimit so it gives how far over the limit the speed is, or 0.', 'Make report use overLimit to choose what to print.', 'Run it with the sample input and check both kinds of line.'],

  // 1.2 Function Definition and Implementation
  '1.2-E2': ['Keep the given first line of area as it is.', 'In the body, return width times height.', RUN],
  '1.2-E3': ['Keep the given first line as it is.', 'In the body, return the Fahrenheit value of c.', 'Make sure the result keeps its decimals.', RUN],
  '1.2-E4': ['Keep the given first line as it is.', 'Compare age with 18.', 'Return 1 for an adult and 0 otherwise.', RUN],
  '1.2-M1': ['Work out how much percent of price is.', 'Return price minus that amount.', 'Keep the decimals in the result.', RUN],
  '1.2-M2': ['Compare a, b and c to find the largest.', 'Return the largest value.', 'Check a case where two values are equal.', RUN],
  '1.2-M3': ['Find out how many digits n has.', 'Make sure 0 counts as one digit.', 'Return the count.', RUN],
  '1.2-M4': ['Read the body and find where the decimals are lost.', 'Fix the body so the average keeps its decimals.', 'Keep the given first line as it is.', RUN],
  '1.2-M5': ['Compare the body with the formula in the task.', 'Find the operator that is wrong.', 'Fix the body, not the first line.', RUN],
  '1.2-H1': ['List the score ranges and the letter for each.', 'Give the right letter for each range.', 'Check the scores at the edge of each range.', RUN],
  '1.2-H2': ['Use a loop, as the task asks.', 'Check what happens when exp is 0.', 'Make the result base multiplied by itself exp times.', RUN],
  '1.2-H3': ['Use a loop with Euclid’s method, as the task asks.', 'Make the result the largest number that divides both a and b.', 'Check a case where one number divides the other.', RUN],
  '1.2-H4': ['Break the rule into its three parts: 4, 100 and 400.', 'Give 1 for a leap year and 0 otherwise.', 'Check a century year that is a leap year and one that is not.', RUN],
  '1.2-H5': ['Find which of the three weight bands kg falls in.', 'Work out the cost for that band, as the task describes.', 'Check the weights at the edge of each band.', RUN],

  // 1.3 Function Invocation and Control Flow
  '1.3-E3': ['Find the given add function.', 'Complete perimeter so it gets its result by calling add.', 'Do not add with + inside perimeter.', RUN],
  '1.3-E4': ['Find the given star function.', 'Make printRating call star n times.', 'Print a newline after the stars.', RUN],
  '1.3-M1': ['Find the given add function.', 'Make total3 add a, b and c using only calls to add.', 'Give the total as the result.', RUN],
  '1.3-M2': ['Find the given max2 and min2.', 'Use them to keep the score from going below 0 or above 100.', 'Give that score as the result.', RUN],
  '1.3-M3': ['Read each function to see what it does.', 'Work out the order the steps must run in.', 'Change the order of the calls in main, not the functions.', 'Run it and check the output.'],
  '1.3-M4': ['Find the given step function.', 'Make applyTwice pass x through step two times.', 'Return the result.', RUN],
  '1.3-M5': ['Find countLogin and read what it does.', 'Find where main should call it.', 'Make main call countLogin twice.', 'Run it and check that it prints 2.'],
  '1.3-H1': ['Write subtotal and withService as the task describes.', 'Make finalBill call subtotal first, then withService.', 'Use integer division for the service charge.', RUN],
  '1.3-H2': ['Write isPrime so it gives 1 for a prime number and 0 otherwise.', 'Make countPrimes check each number from 2 to limit with isPrime.', 'Make countPrimes give the number of primes it found.', RUN],
  '1.3-H3': ['Write forward and back so each moves pos by n.', 'Make run choose forward for F and back for B.', 'Return pos unchanged for any other command.', RUN],
  '1.3-H4': ['Write basePoints for 1 point per 20 pesos.', 'Write bonus so it returns only the extra points.', 'Make totalPoints add the base points and the bonus.', RUN],
  '1.3-H5': ['Write tier1 for the first 10 m³.', 'Write tier2 for anything above 10 m³.', 'Make bill add the two tiers.', RUN],

  // 1.4 Return Values and Void Functions
  '1.4-E2': ['Find the line in doubleIt that prints the value.', 'Change doubleIt so it returns the value instead.', 'Check that the return type lets a value come back.', RUN],
  '1.4-E3': ['Find the call to readSensor in main.', 'Store the value it returns in a variable named reading.', 'Leave the printf as it is.', RUN_INPUT],
  '1.4-E5': ['Complete showScore so it prints the score in the given format.', 'End the line with a newline.', 'Do not return a value.', RUN],
  '1.4-M1': ['Make maxOf work out the larger of its two values.', 'Make the result usable in arithmetic instead of printing it.', RUN],
  '1.4-M2': ['Read each path through the function.', 'Find the path that ends without a return.', 'Make every path return 1 for allowed or 0 otherwise.', RUN],
  '1.4-M3': ['Find the call to applyFee in main.', 'See what happens to the value applyFee returns.', 'Fix main so balance gets the new value.', 'Run it and check the output.'],
  '1.4-M4': ['Add up the three values.', 'Return the exact average, with its decimals.', RUN],
  '1.4-M5': ['Find which of a and b is larger.', 'Return how far apart they are, never a negative number.', 'Do not use abs.', RUN],
  '1.4-H1': ['Go through s one character at a time.', 'Count each lowercase a, e, i, o and u.', 'Return the count.', RUN],
  '1.4-H2': ['Handle negative numbers, zero and positive numbers.', 'Return -1, 0 or 1 for each case.', RUN],
  '1.4-H3': ['Write stockValue so it returns the value of the stock.', 'Make printStock call stockValue.', 'Print the name and the value in the given format.', RUN],
  '1.4-H4': ['Take the digits of n one at a time.', 'Add them up to get the result.', 'Check the case where n is 0.', RUN],
  '1.4-H5': ['Return 0 early for a pin outside 1000 to 9999.', 'Return 0 early for 1234.', 'Return 1 for every other pin.', RUN],

  // 1.5 Variable Scope and Lifetime
  '1.5-E1': ['Find each variable that has the same name in main and in the function.', 'Follow which box each line changes.', 'Type the final value of each box.'],
  '1.5-E3': ['Find the variable addBonus uses that belongs to another function.', 'Give addBonus a second parameter for the bonus.', 'Update the call in main to pass the bonus.', RUN_INPUT],
  '1.5-E4': ['Find the global sales.', 'Complete sell so it adds 1 to sales.', RUN],
  '1.5-M1': ['Keep the last ticket number in a static local.', 'Return the next number on each call.', 'Make the first call return 1.', RUN],
  '1.5-M2': ['Find the second total declared inside the loop.', 'Make the loop add to the outer total instead.', 'Return the real sum.', RUN],
  '1.5-M3': ['Find the global total.', 'Make addSale add the amount to the total.', 'Make resetTotal set the total back to 0.', RUN],
  '1.5-M4': ['Find where sum is declared.', 'Make sum keep its value across the whole loop.', 'Return the total after the loop.', RUN],
  '1.5-M5': ['Keep a count that lasts between calls.', 'Add 1 to the count on each call.', 'Return the count.', RUN],
  '1.5-H1': ['Keep the sum and the count in static locals.', 'Update both on each call.', 'Return the average of all values so far, with its decimals.', RUN],
  '1.5-H2': ['Keep the last id in a value that lasts between calls.', 'Return 1001 on the first call and one more on each call after.', RUN],
  '1.5-H3': ['Keep the balance in a value that lasts between calls.', 'Ignore negative amounts.', 'Add the amount and return the new balance.', RUN],
  '1.5-H4': ['Keep the current streak in a value that lasts between calls.', 'Add 1 for a day that is done.', 'Reset the streak to 0 on a missed day, then return it.', RUN],
  '1.5-H5': ['Count the calls in a static local.', 'Compare the count with the global limit.', 'Return 1 while the count is at most the limit, and 0 after.', RUN],

  // 1.6 Basic Recursion and Base-Case Termination
  '1.6-E3': ['Find where sumTo calls itself.', 'Add a base case so sumTo of 0 returns 0.', RUN],
  '1.6-E4': ['Give 1 when exp is 0.', 'Otherwise, follow the rule in the task.', RUN],
  '1.6-E5': ['Print the current number on its own line.', 'Call printDown again with a smaller number.', 'Stop after printing 1.', RUN],
  '1.6-M1': ['Give the values the task sets for 0 and 1.', 'For a larger n, use the two numbers before it.', 'Make fib call itself, as the task asks.', RUN],
  '1.6-M2': ['Decide when the number is small enough to stop.', 'Make sumDigits call itself on a smaller number.', 'Do not use a loop.', RUN],
  '1.6-M3': ['Follow the function by hand for an odd number.', 'Find why it never stops.', 'Fix the base case so it stops when n reaches 0 or below.', RUN],
  '1.6-M4': ['Print the last digit of n.', 'Call reverseDigits again for the digits that are left.', 'Print nothing else, not even a newline.', RUN],
  '1.6-M5': ['Find the base case.', 'Find the recursive call and see which way the value moves.', 'Fix the call so it moves toward the base case.', RUN],
  '1.6-H1': ['Give a when b is 0.', 'Otherwise call gcd again with smaller numbers, as Euclid’s method does.', 'Solve it recursively, as the task asks.', RUN],
  '1.6-H2': ['Choose the base case for an empty array.', 'Check one element, then call countIn for the rest.', 'Do not use a loop.', RUN],
  '1.6-H3': ['Compare the characters at lo and hi.', 'Stop when lo and hi meet or cross.', 'Otherwise call isPal for the part in between.', RUN],
  '1.6-H4': ['Print 0 when n is 0.', 'Print the higher binary digits first, using recursion.', 'Print the last binary digit after them.', RUN],
  '1.6-H5': ['Choose the base case for an empty array.', 'Add one element to the sum of the rest.', 'Do not use a loop.', RUN],

  // 1.7 Independent Modular Program Design
  '1.7-E1': ['Write tip for 15% of the bill, with integer division.', 'Make totalWithTip use tip.', 'Make the total the bill plus the tip.', RUN],
  '1.7-E2': ['Write isEven so it gives 1 for an even number and 0 otherwise.', 'Make countEven call isEven for each element.', 'Make countEven give how many are even.', RUN],
  '1.7-E3': ['Write area for the base of the box.', 'Make volume call area, then use the height.', RUN],
  '1.7-E4': ['Write overtimeHours for the hours above 40.', 'Make weeklyPay pay the normal hours at the rate.', 'Pay the overtime hours at twice the rate, using overtimeHours.', RUN],
  '1.7-E5': ['Write isHot for temperatures of 32 and above.', 'Make label use isHot to choose the word.', 'Print hot or ok.', RUN],
  '1.7-M1': ['Write average for all the values it is given.', 'Write letter to turn an average into a grade.', 'Make report use both and print in the given format.', RUN],
  '1.7-M2': ['Write hasDigit and hasUpper so each gives 1 or 0.', 'Make strength give one point for a length of 8 or more.', 'Add the results of hasDigit and hasUpper to it.', RUN],
  '1.7-M3': ['Write energyCost for the two price bands.', 'Write tax for 12%, with integer division.', 'Make bill use energyCost and tax.', RUN],
  '1.7-M4': ['Write minOf and maxOf for all the values they are given.', 'Make range use them.', 'Make the result the largest minus the smallest.', RUN],
  '1.7-M5': ['Write hoursParked, rounding up to whole hours.', 'Write fee at 30 per hour, up to 200.', 'Make receipt use both and print in the given format.', RUN],
  '1.7-H1': ['Write avg3 for the average of three scores.', 'Write passed for an average of 75 or more.', 'Make countPassed check each student’s row with the other two.', RUN],
  '1.7-H2': ['Write countUnits for how many of one unit fit in an amount.', 'Make coinsNeeded use countUnits for 100, 50, 20 and then 1.', RUN],
  '1.7-H3': ['Write isLetter for one character.', 'Make countLetters use isLetter on each character.', 'Write countWords for words separated by single spaces, with 0 for an empty string.', RUN],
  '1.7-H4': ['Write interest for 2% of the balance, with integer division.', 'Write afterMonth for one month of interest and one payment.', 'Make balanceAfter repeat afterMonth for each month, never going below 0.', RUN],
  '1.7-H5': ['Write needsReorder to tell when stock is below minStock.', 'Write reorderQty for how much to order, never less than 0.', 'Make totalReorder add up the quantities for the items that need it.', RUN],

  // 1.8 Efficient Control-Flow and Scope Reasoning
  '1.8-E2': ['Read the function from top to bottom.', 'Find the return that ends it too soon.', 'Fix it so all the work is done before the function returns.', RUN],
  '1.8-E3': ['Find where the discount is applied.', 'Check which lines belong to the condition.', 'Fix it so the discount applies only when amount is 1000 or more.', RUN],
  '1.8-E5': ['Read the condition.', 'Find where it sets level instead of comparing it.', 'Fix it so it returns 1 only when level equals 3.', RUN],
  '1.8-M1': ['Read how n changes in the loop.', 'Find why the loop never stops.', 'Fix it so n goes down by 1 each step.', RUN],
  '1.8-M2': ['Find which variable holds the largest value and which holds its index.', 'Check which one is returned.', 'Fix it so the index of the largest element is returned.', RUN],
  '1.8-M3': ['Find the counter in allow.', 'See why it starts again on every call.', 'Make it keep its value between calls.', RUN],
  '1.8-M4': ['Read both paths: below 20000 and the rest.', 'Find the path that has no return.', 'Return 10% with integer division on that path.', RUN],
  '1.8-M5': ['Read where the loop starts and ends.', 'Find the element it misses.', 'Fix the loop so it adds all n elements.', RUN],
  '1.8-H1': ['Read both functions and how finalGrade uses them.', 'Find the bug in each function.', 'Fix both so finalGrade returns the correct letter.', RUN],
  '1.8-H2': ['Read the base case and the recursive call of digits.', 'Check what happens for 0 and for a number with one digit.', 'Fix the bugs so digits of 0 is 1.', RUN],
  '1.8-H3': ['Read both functions and how totalWithFee uses them.', 'Find the scope bug and the return bug.', 'Fix both so the fee is added only for totals under 500.', RUN],
  '1.8-H4': ['Check isPrime for 0, 1 and 2.', 'Check it for a few small numbers you can work out by hand.', 'Fix the cases it gets wrong.', RUN],
  '1.8-H5': ['Read transfer and how it uses fee.', 'Check whether the balance covers the amount and the fee first.', 'Fix the order so the balance changes only when it does.', RUN],
}

/** The steps for one activity, or none (Pointers and Parameter Passing are not written yet). */
export const stepsFor = (id: string, kind: string): string[] | undefined => STEPS[id] ?? (kind === 'trace' && id.startsWith('1.') ? TRACE_STEPS : undefined)
