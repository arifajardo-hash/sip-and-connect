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
  starterHeading: "A couple of things to get going",
  /** Pre-round reminder. `day` is e.g. "Friday". */
  reminder: (day: string) => `Next round pairs ${day}. You're in — want to sit this one out or pause for a while?`,
  reminderButtons: { skip: "Skip next round", pause: "Pause me", stay: "Keep me in" },
  skipped: "Got it. You're sitting this round out. You'll be back in for the next one.",
  paused: "You're on a break. Hop back in whenever.",
  resumed: "You're back in. Next round, you're on the list.",
  /** Session feedback. */
  feedback: (partner: string) => `Did you and ${partner} manage to connect? No wrong answer.`,
  feedbackButtons: { connected: "We connected", notYet: "Not yet" },
  value: "How was this round for you?",
  starterVote: "Was that a good one?",
  joined: "You're in. Add a line or two about yourself and you'll be in the next round.",
  noCircle: "This channel doesn't have a Circle yet. Ask an organizer to run /sip setup here first.",
  circleCreated: (name: string) => `${name} is a Circle now. Anyone here can type /sip join.`,
  cadenceChanged: (cadence: string) => `Heads up: this Circle now pairs ${cadence}.`,
};

export const ui = {
  cta: { startCircle: "Start a Circle", howItWorks: "See how it works", whatsCircle: "What's a Circle?", runRound: "Run a round", joinRound: "Join the next round", saveIntro: "Save my intro", pause: "Pause me", resume: "Hop back in", sendFeedback: "Send feedback", share: "Pin it to the wall" },
  empty: {
    circle: { title: "Quiet in here.", body: "Be the first to pull up a chair." },
    history: { title: "No coffees yet.", body: "Your first round is coming. Your first punch will be right here." },
    wall: { title: "The wall's bare.", body: "Pin a photo, a highlight or a question for the Circle." },
    feedback: { title: "Nothing here yet.", body: "When someone sends an idea or a bug, it lands here." },
  },
  paused: { title: "You're on a break.", body: "Hop back in whenever." },
  expired: { title: "That link's gone cold.", body: "Grab a fresh one in Slack with /sip me." },
  errors: {
    runRound: "That round didn't run. Check your connection and try again.",
    save: "That didn't save. Check your connection and try again.",
    notOrganizer: "Only this Circle's organizers can change that.",
    signedOut: "Your link ran out. Type /sip me in Slack for a fresh one.",
    tooBig: "That photo's over 5 MB. Try a smaller one.",
    notImage: "That file isn't a photo. JPEG, PNG or WebP works.",
  },
};
