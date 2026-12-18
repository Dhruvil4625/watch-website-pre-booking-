export const TITLE_AUDIO_URL = "/audio/GTC-Title.mp3";

export const titles = {
  opening: {
    id: "entering", primaryText: "Discover Your", accentText: "Time",
    revealMode: "wave", durationSeconds: 3.2, audioUrl: TITLE_AUDIO_URL,
  },
  closing: {
    id: "closing", primaryText: "It’s Time", accentText: "Gujarat Time Watch Company",
    revealMode: "hero-shift", durationSeconds: 5.2, audioUrl: TITLE_AUDIO_URL,
  },
} as const;

export const films = {
  temple: "/videos/GTC-Review-Desktop.mp4",
  crown: "/videos/GTC-Crown-Gold-Desktop.mp4",
  bracelet: "/videos/GTC-Bracelet-Web.mp4",
  rotor: "/videos/GTC-Rotor-Web.mp4",
} as const;

export const details = [
  { id: "crown", name: "Crown", title: "Look for the crest on the crown." },
  { id: "bracelet", name: "Bracelet", title: "Follow the light across each link." },
  { id: "rotor", name: "Rotor", title: "Find the peaks engraved on the rotor." },
] as const;
export type Detail = (typeof details)[number];
