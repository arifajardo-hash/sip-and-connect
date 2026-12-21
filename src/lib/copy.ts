/**
 * Brand voice in one place: warm, first-name basis, low-pressure.
 * Buttons name the outcome, and an action keeps its name through the whole flow.
 * Errors explain plainly and never apologize.
 */

const list = (names: string[]) =>
  names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

export const slackCopy = {
  /** Match DM. For a trio, pass both partners. */
  match: (partners: string[]) =>
    `You've been paired with ${list(partners)} this round. Here's a bit about them and a couple of things to get going. Find a time that suits you ${partners.length > 1 ? "all" : "both"}.`,
  noIntro: "Hasn't added a line yet. A simple hello works.",
  starterHeading: "A couple of things to get going",
  /** Pre-round reminder. `day` is e.g. "Friday". */
  reminder: (day: string) => `Next round pairs ${day}. You're in — want to sit this one out or pause for a while?`,
  reminderButtons: { skip: "Skip next round", pause: "Pause me", stay: "Keep me in" },
  skipped: "Got it. You're sitting this round out. You'll be back in for the next one.",
  paused: "You're on a break. Hop back in whenever.",
  resumed: "You're back in. Next round, you're on the list.",
  stayedIn: "You're in for the next round.",
  notInCircle: "You're not in this Circle yet. Type /sip join to pull up a chair.",
  /** Session feedback. */
  feedback: (partner: string) => `Did you and ${partner} manage to connect? No wrong answer.`,
  feedbackButtons: { connected: "We connected", notYet: "Not yet" },
  feedbackNoted: { connected: "Noted: you two connected. Glad to hear it.", not_yet: "Noted: not yet. No pressure, there's another round coming." },
  value: "How was this round for you?",
  rated: (n: number) => `Thanks. You rated this round ${n} out of 5.`,
  starterVote: "Was that a good one?",
  voteButtons: { up: "Good one", down: "Not for me" },
  voted: { up: "You liked that one.", down: "Not your kind of question. Noted." },
  feedbackAsked: (n: number) => `${n} feedback ${n === 1 ? "ask" : "asks"} sent.`,
  noFeedbackDue: "Nothing to ask about yet. Run a round first.",
  wallNotMember: "You need to be in this Circle to see its wall. Type /sip join in its channel.",
  joined: "You're in. Check your DMs for a link to add a line or two about yourself.",
  alreadyIn: "You're already in this Circle. Here's a fresh link in your DMs.",
  sentLink: "Sent. Check your DMs.",
  noParticipant: "You're not in a Circle yet. Type /sip join in a Circle's channel.",
  linkDm: (url: string) => `Here's your page: <${url}|Open my page>. It works once and runs out in 15 minutes.`,
  setupInChannel: "Run /sip setup in the channel you want to make a Circle.",
  alreadyCircle: "This channel is already a Circle. Type /sip join to pull up a chair.",
  notHere: "Sip & Connect isn't switched on in this channel yet.",
  usage: "Here's what works: /sip setup (make this channel a Circle), /sip join (pull up a chair), /sip me (a fresh link to your page), /sip pause and /sip resume (step out or back in), /sip run (organizers: pair up a round now), /sip history, /sip feedback and /sip wall (a fresh link to each page), /sip dashboard (organizers: your Circles).",
  runWorking: "Pairing now. Give it a moment.",
  roundMade: (pairs: number, people: number) => `A new round is paired: ${people} people in ${pairs} ${pairs === 1 ? "group" : "groups"}. Check your DMs.`,
  notEnough: "A round needs at least two people. Ask others to type /sip join, or check who's paused or sitting this one out.",
  circlePaused: "This Circle is paused, so no rounds run.",
  hiccup: "That didn't go through. Try the command again.",
  noCircle: "This channel doesn't have a Circle yet. Ask an organizer to run /sip setup here first.",
  circleCreated: (name: string) => `${name} is a Circle now. Anyone here can type /sip join.`,
  cadenceChanged: (cadence: string) => cadence === "manual" ? "Heads up: this Circle now pairs only when an organizer runs a round." : `Heads up: this Circle now pairs ${cadence}.`,
  circleStatus: (status: string) => status === "paused" ? "Heads up: this Circle is on a break. No rounds until an organizer turns it back on." : "Heads up: this Circle is back. Rounds are on again.",
};

export const ui = {
  cta: { startCircle: "Brew your own circle", howItWorks: "See how it works", whatsCircle: "What's a Circle?", runRound: "Run a round", joinRound: "Join the next round", saveIntro: "Save my intro", pause: "Pause me", resume: "Hop back in", sendFeedback: "Send feedback", share: "Pin it to the wall" },
  empty: {
    circle: { title: "Quiet in here.", body: "Be the first to pull up a chair." },
    history: { title: "No coffees yet.", body: "Your first round is coming. Your first punch will be right here." },
    wall: { title: "The wall's bare.", body: "Pin a photo, a highlight or a question for the Circle." },
    feedback: { title: "Nothing here yet.", body: "When someone sends an idea or a bug, it lands here." },
  },
  feedbackPage: { title: "Got an idea? A bug?", body: "Tell us what would make Sip & Connect better. A real person reads every one.", sent: "Sent. Thank you." },
  dashboard: { title: "Your Circles", body: "Who's in, who's been paired, and what people are saying.", noCircles: { title: "No Circles to run yet.", body: "Type /sip setup in a channel to make one." }, saved: "Saved. The Circle's been told.", savedQuiet: "Saved." },
  wallPage: { title: "The Circle wall", body: "Photos, highlights and questions the Circle chose to share." },
  historyPage: { title: "Your coffees", body: "Every round you've been part of." },
  paused: { title: "You're on a break.", body: "Hop back in whenever." },
  expired: { title: "That link's gone cold.", body: "Grab a fresh one in Slack with /sip me." },
  errors: {
    runRound: "That round didn't run. Check your connection and try again.",
    save: "That didn't save. Check your connection and try again.",
    notOrganizer: "Only this Circle's organizers can change that.",
    signedOut: "Your link ran out. Type /sip me in Slack for a fresh one.",
    tooBig: "That photo's over 5 MB. Try a smaller one.",
    notImage: "That file isn't a photo. JPEG, PNG or WebP works.",
    tooMany: "That's a lot at once. Give it a few minutes and try again.",
    noText: "Add a few words first.",
  },
};
