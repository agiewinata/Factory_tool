// English words for signing in, the company, the team and the settings.
import type { account as id } from './id-account';

export const account: typeof id = {
  auth: {
    in: ['Sign in', 'To see your mills.', 'Sign in'], up: ['Make an account', 'If the owner already added your email, use that one.', 'Make an account'],
    forgot: ['Forgot password', 'We email you a link to make a new password.', 'Send link'], newpw: ['New password', 'Make a new password for your account.', 'Save'],
  },
  signIn: 'Sign in', signOut: 'Sign out', email: 'Email', password: 'Password', newPw: 'New password', pwHint: 'At least 8 letters or numbers.', haveAcc: 'Have an account? Sign in', noAcc: 'No account yet? Make one', forgotQ: 'Forgot your password?',
  checkMail: 'Check your email and click the confirmation link, then sign in.', authErr: 'Wrong email or password.', pwShort: 'A password needs at least 8 letters or numbers.', pwChanged: 'Your password is changed.', pwWrong: 'Wrong password.',
  linkSent: 'If that email has an account, the link is on its way. Check your email.', linkOld: 'This link no longer works. Ask for a new one from Forgot your password.', mailErr: 'The email cannot be sent right now. Try again later.',
  notConfirmed: 'This email is not confirmed yet. We just sent a new link: click it first, then sign in.', confirmed: 'Your email is confirmed. You can sign in now.', confirmOld: 'This link has run out. Sign in with your password, and we send a new one.',
  codeAgain: 'Time is up. Sign in with your password again, then type the new code.', tooMany: 'Too many tries. Wait a moment and try again.',
  notConfigured: 'The app is not connected to a database yet. Fill in DATABASE_URL in the .env file, run npm run db:setup, then start it again.',

  mfaS: 'Besides the password, ask for a 6-digit code from an app on your phone (Google Authenticator or similar). A stolen password alone is then not enough to get in. Recommended for owners.', mfaStart: 'Turn on 2-step login', mfaScan: 'Open your authenticator app, add an account, then scan this code.', mfaKey: 'Cannot scan? Type this key:', mfaCode: '6-digit code', mfaConfirm: 'Turn on',
  mfaDone: '2-step login is on.', mfaWrong: 'Wrong or expired code. Try the new one.', mfaOn: 'On.', mfaOnS: 'Each time you sign in, you are asked for a code from the authenticator app. Without it your account is less safe.', mfaOffBtn: 'Turn off 2-step login', mfaOffDone: '2-step login is off.', mfaPw: 'Your password, to be sure it is you',
  mfaAsk: 'Open the authenticator app on your phone and type the 6-digit code for Giling.', mfaLost: 'Lost your phone? Ask whoever runs the Giling server to turn off your 2-step login.',

  setupT: 'Get started', setupS: 'Make your company and first mill, or try it first with an example.', newOrg: 'Add another company', newOrgS: 'Separate from this one, with its own mills and records', noNewOrg: 'This account cannot start a company yet. Ask the owner to add your email in Settings, Team.',
  company: 'Company name', companyEg: 'For example PB Winata', companyHint: 'Shows on receipts and reports.', companyEdit: 'change the name', orgPick: 'Company', orgOpen: 'Open now', millName: 'Mill name', millEg: 'For example the village, Haurgeulis', capT: 'Capacity (tonnes of rice a day)', create: 'Make the company',
  demo: 'Try it first with an example', demoMaking: 'Making the example…', invited: 'If a mill owner invited you, ask them to add this email:',

  manageT: 'Manage', helpT: 'Help', guideL: 'Guide for staff', privacyL: 'Privacy policy', lang: 'Language', lettersL: 'Letter size', lettersNormal: 'Normal', lettersBig: 'Big',
  addMill: 'Add a mill', addMillHint: 'People who may use all mills can use this one straight away.', copyFrom: (m) => `The same as ${m}`, copyWhat: (k) => `Milling cost, HPP and HET prices, the photo rule, and ${k} machines. You can change them later.`, millAdded: (m) => `${m} is added.`, millSame: 'There is already a mill with that name.',
  millCost: 'Milling cost per kg of rice (Rp)', millCostS: 'Used until expenses are recorded for 28 days.', bypKg: 'By-products per kg of rice (Rp)', bypKgS: 'From bran, husk and broken rice.', hppKg: 'Paddy HPP (Rp per kg)', hppKgS: 'The government’s buying price.', hetKg: 'Rice HET (Rp per kg)', hetKgS: 'The government’s highest shop price.',
  placeL: 'Place, for the drying weather', placeKnown: 'Filled in.', placeNone: 'Not filled in yet.', placeHere: 'Use where this phone is', placeTyped: 'Type it yourself', placeNo: 'The place of this phone cannot be read. Allow it in your browser, or type it yourself.', lat: 'Latitude', lon: 'Longitude',
  role: 'Job', invite: 'Add a person', you: 'You', nameL: 'Name', nameHint: 'So it is clear who recorded something.', inviteHint: 'This person signs in with it.', inviteWa: 'Send the invitation on WhatsApp',
  inviteText: (x) => `Hi${x.name ? ' ' + x.name : ''}, you are invited to use Giling for ${x.company}.\n\n1. Open ${x.link}\n2. Press "Make an account" and use the email ${x.email}\n3. Click the link in your email, then sign in.`,
  millWhat: 'Today, stock, machines and rice quality', remove: 'Remove', removeBtn: 'Remove from the team', removeQ: (x) => `Remove ${x} from the team?`, removeS: 'This person can no longer open this company. Their records stay.', removed: 'Removed from the team.',
  roles: { owner: 'Owner', manager: 'Manager', clerk: 'Gate clerk', operator: 'Mill operator', accountant: 'Accountant', viewer: 'View only' },
  roleCan: {
    owner: 'Sees and changes everything.', manager: 'Records, pays and puts records right. Cannot manage the team.', clerk: 'Records trucks and paddy purchases. Does not see profit.',
    operator: 'Records milling results and machine service. Does not see money.', accountant: 'Sees all money, records expenses and payments from buyers.', viewer: 'Sees everything, cannot change anything.',
  },
  backupS: 'Download every record of the company, deleted ones too, in one Excel file. Keep it somewhere safe, such as a personal Google Drive. Weekly is a good habit.', backupBtn: 'Download backup', backupMaking: 'Preparing…', backupDone: 'Backup downloaded.', backupWhat: 'Item', backupVal: 'Value', backupAt: 'Made',
  pdpS: 'Phone numbers and villages are personal data (Indonesia’s UU PDP). Erase them when the person asks. Names stay on old records.', pdpErase: 'Erase number and village', pdpNone: 'No phone numbers or villages are saved yet.', pdpQ: (x) => `Erase the phone number and village of ${x}?`, pdpQS: 'This cannot be undone.', pdpDone: 'Personal details erased.',
};
