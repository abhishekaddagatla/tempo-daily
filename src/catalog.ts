export type Tier = 1 | 2 | 3;

export interface Song {
  id: string;
  title: string;
  artist: string;
  /** Canonical quarter-note BPM. */
  bpm: number;
  /** How the groove commonly feels; half/double-time answers are accepted for every song. */
  feel?: 'straight' | 'half-time' | 'double-time' | 'odd-meter';
  meter?: string;
  /** 1 = widely known staple, 2 = trickier pulse / half-double feel, 3 = curveball or deeper cut. */
  tier: Tier;
}

// NOTE: BPMs are canonical values to the best of current knowledge — verify before launch.
export const CATALOG: Song[] = [
  // Tier 1 — staples
  { id: 'billie-jean', title: 'Billie Jean', artist: 'Michael Jackson', bpm: 117, feel: 'straight', meter: '4/4', tier: 1 },
  { id: 'another-one-bites', title: 'Another One Bites the Dust', artist: 'Queen', bpm: 110, feel: 'straight', meter: '4/4', tier: 1 },
  { id: 'stayin-alive', title: "Stayin' Alive", artist: 'Bee Gees', bpm: 104, feel: 'straight', meter: '4/4', tier: 1 },
  { id: 'uptown-funk', title: 'Uptown Funk', artist: 'Mark Ronson ft. Bruno Mars', bpm: 115, feel: 'straight', meter: '4/4', tier: 1 },
  { id: 'seven-nation-army', title: 'Seven Nation Army', artist: 'The White Stripes', bpm: 124, feel: 'straight', meter: '4/4', tier: 1 },
  { id: 'shape-of-you', title: 'Shape of You', artist: 'Ed Sheeran', bpm: 96, feel: 'straight', meter: '4/4', tier: 1 },
  { id: 'rolling-in-the-deep', title: 'Rolling in the Deep', artist: 'Adele', bpm: 105, feel: 'straight', meter: '4/4', tier: 1 },
  { id: 'get-lucky', title: 'Get Lucky', artist: 'Daft Punk ft. Pharrell Williams', bpm: 116, feel: 'straight', meter: '4/4', tier: 1 },
  { id: 'dont-stop-believin', title: "Don't Stop Believin'", artist: 'Journey', bpm: 119, feel: 'straight', meter: '4/4', tier: 1 },
  { id: 'smells-like-teen-spirit', title: 'Smells Like Teen Spirit', artist: 'Nirvana', bpm: 117, feel: 'straight', meter: '4/4', tier: 1 },
  { id: 'dancing-queen', title: 'Dancing Queen', artist: 'ABBA', bpm: 101, feel: 'straight', meter: '4/4', tier: 1 },
  { id: 'september', title: 'September', artist: 'Earth, Wind & Fire', bpm: 126, feel: 'straight', meter: '4/4', tier: 1 },
  { id: 'levitating', title: 'Levitating', artist: 'Dua Lipa', bpm: 103, feel: 'straight', meter: '4/4', tier: 1 },
  { id: 'bad-romance', title: 'Bad Romance', artist: 'Lady Gaga', bpm: 119, feel: 'straight', meter: '4/4', tier: 1 },
  { id: 'superstition', title: 'Superstition', artist: 'Stevie Wonder', bpm: 100, feel: 'straight', meter: '4/4', tier: 1 },
  { id: 'under-pressure', title: 'Under Pressure', artist: 'Queen & David Bowie', bpm: 114, feel: 'straight', meter: '4/4', tier: 1 },

  // Tier 2 — trickier pulse, half/double-time feel
  { id: 'blinding-lights', title: 'Blinding Lights', artist: 'The Weeknd', bpm: 171, feel: 'double-time', meter: '4/4', tier: 2 },
  { id: 'happy', title: 'Happy', artist: 'Pharrell Williams', bpm: 160, feel: 'double-time', meter: '4/4', tier: 2 },
  { id: 'take-on-me', title: 'Take On Me', artist: 'a-ha', bpm: 169, feel: 'double-time', meter: '4/4', tier: 2 },
  { id: 'mr-brightside', title: 'Mr. Brightside', artist: 'The Killers', bpm: 148, feel: 'straight', meter: '4/4', tier: 2 },
  { id: 'lose-yourself', title: 'Lose Yourself', artist: 'Eminem', bpm: 171, feel: 'half-time', meter: '4/4', tier: 2 },
  { id: 'old-town-road', title: 'Old Town Road', artist: 'Lil Nas X', bpm: 136, feel: 'half-time', meter: '4/4', tier: 2 },
  { id: 'humble', title: 'HUMBLE.', artist: 'Kendrick Lamar', bpm: 150, feel: 'half-time', meter: '4/4', tier: 2 },
  { id: 'bad-guy', title: 'bad guy', artist: 'Billie Eilish', bpm: 135, feel: 'straight', meter: '4/4', tier: 2 },
  { id: 'toxic', title: 'Toxic', artist: 'Britney Spears', bpm: 143, feel: 'straight', meter: '4/4', tier: 2 },
  { id: 'umbrella', title: 'Umbrella', artist: 'Rihanna ft. JAY-Z', bpm: 87, feel: 'half-time', meter: '4/4', tier: 2 },
  { id: 'hey-ya', title: 'Hey Ya!', artist: 'OutKast', bpm: 159, feel: 'straight', meter: '4/4 (with 2/4 bar)', tier: 2 },
  { id: 'everlong', title: 'Everlong', artist: 'Foo Fighters', bpm: 158, feel: 'double-time', meter: '4/4', tier: 2 },
  { id: 'redbone', title: 'Redbone', artist: 'Childish Gambino', bpm: 160, feel: 'half-time', meter: '4/4', tier: 2 },
  { id: 'feel-good-inc', title: 'Feel Good Inc.', artist: 'Gorillaz', bpm: 139, feel: 'straight', meter: '4/4', tier: 2 },
  { id: 'clocks', title: 'Clocks', artist: 'Coldplay', bpm: 131, feel: 'straight', meter: '4/4', tier: 2 },
  { id: 'beat-it', title: 'Beat It', artist: 'Michael Jackson', bpm: 139, feel: 'straight', meter: '4/4', tier: 2 },

  // Tier 3 — curveballs and deeper cuts
  { id: 'take-five', title: 'Take Five', artist: 'The Dave Brubeck Quartet', bpm: 172, feel: 'odd-meter', meter: '5/4', tier: 3 },
  { id: 'get-ur-freak-on', title: 'Get Ur Freak On', artist: 'Missy Elliott', bpm: 178, feel: 'half-time', meter: '4/4', tier: 3 },
  { id: 'teardrop', title: 'Teardrop', artist: 'Massive Attack', bpm: 77, feel: 'straight', meter: '4/4', tier: 3 },
  { id: 'karma-police', title: 'Karma Police', artist: 'Radiohead', bpm: 75, feel: 'straight', meter: '4/4', tier: 3 },
  { id: 'tom-sawyer', title: 'Tom Sawyer', artist: 'Rush', bpm: 88, feel: 'straight', meter: '4/4 (7/8 sections)', tier: 3 },
  { id: 'da-funk', title: 'Da Funk', artist: 'Daft Punk', bpm: 111, feel: 'straight', meter: '4/4', tier: 3 },
  { id: 'electric-feel', title: 'Electric Feel', artist: 'MGMT', bpm: 103, feel: 'straight', meter: '4/4', tier: 3 },
  { id: 'midnight-city', title: 'Midnight City', artist: 'M83', bpm: 105, feel: 'straight', meter: '4/4', tier: 3 },
  { id: 'no-diggity', title: 'No Diggity', artist: 'Blackstreet ft. Dr. Dre', bpm: 89, feel: 'straight', meter: '4/4', tier: 3 },
  { id: 'ms-jackson', title: 'Ms. Jackson', artist: 'OutKast', bpm: 95, feel: 'straight', meter: '4/4', tier: 3 },
  { id: 'crazy', title: 'Crazy', artist: 'Gnarls Barkley', bpm: 112, feel: 'straight', meter: '4/4', tier: 3 },
  { id: 'dreams', title: 'Dreams', artist: 'Fleetwood Mac', bpm: 120, feel: 'straight', meter: '4/4', tier: 3 },
  { id: 'around-the-world', title: 'Around the World', artist: 'Daft Punk', bpm: 121, feel: 'straight', meter: '4/4', tier: 3 },
  { id: 'rappers-delight', title: "Rapper's Delight", artist: 'The Sugarhill Gang', bpm: 111, feel: 'straight', meter: '4/4', tier: 3 },
  { id: 'africa', title: 'Africa', artist: 'Toto', bpm: 92, feel: 'straight', meter: '4/4', tier: 3 },
  { id: 'hotel-california', title: 'Hotel California', artist: 'Eagles', bpm: 74, feel: 'straight', meter: '4/4', tier: 3 },
];
