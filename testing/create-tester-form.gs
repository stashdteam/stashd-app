/**
 * Stashd beta tester form: builds an editable Google Form (+ a Sheet for the answers)
 * in the Google account that runs it. Run it once while signed in as stashd.team@gmail.com:
 *   1. Open script.google.com → New project.
 *   2. Delete what's there, paste this whole file, tap Save.
 *   3. Pick "createStashdTesterForm" at the top and tap Run. Allow the permissions it asks for.
 *   4. Open "Execution log": it shows the links to edit, share and see answers.
 * Running it again makes a second copy (it never changes or deletes the first one).
 */
function createStashdTesterForm() {
  var form = FormApp.create('Stashd beta: tell us what you think');
  form.setDescription(
    'Thanks for testing Stashd! It takes about 5 minutes. ' +
    'Be honest: what\'s confusing or broken helps us most. ' +
    'Your answers are only seen by the Stashd team.');
  form.setAllowResponseEdits(true);
  form.setProgressBar(true);
  form.setConfirmationMessage('Thank you! You just made Stashd better. 💛 If you spot anything else, email stashd.team@gmail.com.');

  // ---------- About you ----------
  form.addSectionHeaderItem().setTitle('About you');
  form.addTextItem().setTitle('Your name or @username').setRequired(true);
  form.addMultipleChoiceItem().setTitle('Which phone did you test on?')
    .setChoiceValues(['iPhone', 'Android']).setRequired(true);
  form.addTextItem().setTitle('Phone model (for example iPhone 15, Galaxy S23)');
  form.addMultipleChoiceItem().setTitle('How often do you shop online or from social media ads?')
    .setChoiceValues(['Weekly', 'A few times a month', 'Monthly', 'Rarely']).setRequired(true);
  form.addCheckboxItem().setTitle('Where do you usually find products you want?')
    .setChoiceValues(['Instagram', 'TikTok', 'Store websites', 'Store apps', 'Friends', 'Pinterest']).showOtherOption(true);
  form.addCheckboxItem().setTitle('Before Stashd, where did you save things you wanted to buy?')
    .setChoiceValues(['Screenshots', 'Sent links to myself on WhatsApp', 'Store wishlists', 'Notes app', 'Pinterest', 'I didn\'t save them'])
    .showOtherOption(true);

  // ---------- Getting started ----------
  section(form, 'Getting started', 'Signing up and your first few minutes.');
  scale(form, 'How easy was signing up?', 'Very hard', 'Very easy', true);
  form.addMultipleChoiceItem().setTitle('How did you sign in?')
    .setChoiceValues(['Email and password', 'Google', 'Apple']).setRequired(true);
  form.addParagraphTextItem().setTitle('Did anything confuse you in the first 5 minutes?');

  // ---------- Saving items ----------
  section(form, 'Saving items', 'Sharing a product to Stashd from another app, pasting a link, or adding it yourself.');
  form.addCheckboxItem().setTitle('Which apps or stores did you share from?')
    .setChoiceValues(['Instagram', 'TikTok', 'Safari or Chrome', 'Zara', 'H&M', 'Shein', 'Local Egyptian stores', 'I only pasted links'])
    .showOtherOption(true);
  form.addMultipleChoiceItem().setTitle('Did the photo, name and price fill in correctly?')
    .setChoiceValues(['Always', 'Mostly', 'Sometimes', 'Rarely', 'I didn\'t try']).setRequired(true);
  form.addParagraphTextItem().setTitle('Paste any product links that didn\'t work')
    .setHelpText('One per line. This helps us make more stores work.');
  form.addMultipleChoiceItem().setTitle('How easy was "Add it yourself" (adding an item with a photo)?')
    .setChoiceValues(['1 (very hard)', '2', '3', '4', '5 (very easy)', 'I didn\'t try']);

  // ---------- Boards and budget ----------
  section(form, 'Boards and budget', '');
  form.addMultipleChoiceItem().setTitle('How many boards did you make?')
    .setChoiceValues(['None', '1–2', '3–5', '6 or more']);
  scale(form, 'How useful are "Left to spend" and board budgets?', 'Not useful', 'Very useful', false);
  form.addMultipleChoiceItem().setTitle('Were prices from other currencies, shown in your currency, clear?')
    .setChoiceValues(['Yes', 'Somewhat', 'No', 'I didn\'t see any']);
  form.addMultipleChoiceItem().setTitle('Did you use Sort or the Store filter?')
    .setChoiceValues(['Yes, it was useful', 'Yes, but it was confusing', 'No']);

  // ---------- Alerts and friends ----------
  section(form, 'Alerts and friends', '');
  form.addMultipleChoiceItem().setTitle('Did you get any price drop or back-in-stock notifications?')
    .setChoiceValues(['Yes', 'No', 'I turned notifications off']);
  form.addCheckboxItem().setTitle('Which of these did you try?')
    .setChoiceValues(['Shared a board', 'Invited someone to a board', 'Followed someone', 'Saved someone\'s board', 'Shared a single item', 'None']);
  scale(form, 'Would you use shared boards for gifts or planning with friends?', 'Never', 'Definitely', false);

  // ---------- Bugs ----------
  section(form, 'Bugs', 'Anything that broke, froze or looked wrong.');
  form.addMultipleChoiceItem().setTitle('Did the app crash or freeze?')
    .setChoiceValues(['No', 'Once', 'More than once']).setRequired(true);
  form.addParagraphTextItem().setTitle('If it crashed or something looked broken, what were you doing?')
    .setHelpText('Tip: on iPhone you can also send feedback with a screenshot straight from TestFlight.');
  form.addTextItem().setTitle('Link to screenshots or a screen recording (optional)')
    .setHelpText('For example a Google Drive or WhatsApp link.');

  // ---------- Overall ----------
  section(form, 'Overall', 'Last few!');
  form.addScaleItem().setTitle('How likely are you to recommend Stashd to a friend?')
    .setBounds(0, 10).setLabels('Not at all likely', 'Extremely likely').setRequired(true);
  form.addTextItem().setTitle('What\'s the ONE feature you\'d miss most if it disappeared?');
  form.addParagraphTextItem().setTitle('What\'s missing that would make you use Stashd every week?');
  form.addMultipleChoiceItem().setTitle('Would you pay for a Pro plan (for example unlimited price alerts and more boards)?')
    .setChoiceValues(['Yes', 'Maybe', 'No']);
  form.addTextItem().setTitle('If yes or maybe, what would it be worth to you per month?');
  form.addMultipleChoiceItem().setTitle('Can we contact you about your answers?')
    .setChoiceValues(['Yes', 'No']).setRequired(true);
  form.addTextItem().setTitle('If yes, your email or WhatsApp number');

  // Answers go to a Google Sheet next to the form.
  var sheet = SpreadsheetApp.create('Stashd beta: answers');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, sheet.getId());

  Logger.log('Edit the form:    ' + form.getEditUrl());
  var link = form.getPublishedUrl();
  try { link = form.shortenFormUrl(link); } catch (e) {}
  Logger.log('Send to testers:  ' + link);
  Logger.log('See the answers:  ' + sheet.getUrl());
}

function section(form, title, help) {
  var p = form.addPageBreakItem().setTitle(title);
  if (help) p.setHelpText(help);
}

function scale(form, title, low, high, required) {
  form.addScaleItem().setTitle(title).setBounds(1, 5).setLabels(low, high).setRequired(!!required);
}
