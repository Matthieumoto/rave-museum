// The 12 archives of the hunt, 2 per zone. Every fact comes from the research
// dossier "Rave in England, 1987-1994" and respects its fact-check section.
// Placement: [x, y, z] in metres, facing: yaw in radians, lie: flat on a surface.

/** @typedef {'Identity'|'Aesthetics'|'Media'|'Impact'} Lens */
/**
 * @typedef {Object} Archive
 * @property {string} id
 * @property {number} zone 1-6
 * @property {string} kind flyer | page | record | notice | document | object
 * @property {Lens} lens
 * @property {string} title
 * @property {string} date
 * @property {string[]} body
 * @property {{ text: string, who: string }} [quote]
 * @property {string} source
 * @property {{ position: number[], yaw?: number, lie?: boolean }} place
 */

export const ZONES = [
  { id: 1, time: '22:00', name: 'The Infoline' },
  { id: 2, time: '23:00', name: 'From Ibiza to Shoom' },
  { id: 3, time: '00:30', name: 'Second Summer of Love' },
  { id: 4, time: '02:00', name: 'Orbital raves and the press' },
  { id: 5, time: '04:00', name: 'Free parties and Castlemorton' },
  { id: 6, time: '06:00', name: 'Dawn: the law of 1994' },
];

/** @type {Archive[]} */
export const ARCHIVES = [
  {
    id: 'infoline', zone: 1, kind: 'flyer', lens: 'Media',
    title: 'A phone number, never a place',
    date: '1989',
    body: [
      'Flyers and pirate radio announced a party name and a phone number, never a place.',
      'On the night, organisers used BT message lines to send ravers to a meeting point: a motorway service station or a car park. From there, convoys of cars drove on to the real venue, a field, a barn or an aircraft hangar.',
      'Secrecy was the answer to the police, and it turned the M25, the motorway around London, into the map of a youth culture.',
    ],
    quote: { text: 'We always gravitated to South Mimms Services', who: 'a raver, quoted by Red Bull' },
    source: 'borosix rave history; Red Bull Music Academy, M25 raves',
    place: { position: [10, 1.5, -11.86], yaw: 0 },
  },
  {
    id: 'pirates', zone: 1, kind: 'object', lens: 'Media',
    title: 'Pirate radio, the other infoline',
    date: '1985 – 1990',
    body: [
      'Kiss FM broadcast as a pirate from 7 October 1985 and got a legal licence on 1 September 1990. Centreforce, a rave pirate, started in East London in May 1989; Sunrise FM and Fantasy FM followed the same year.',
      'The police answered with technology. Kent Police created the Pay Party Unit, nicknamed the "Acid House Squad", led by Chief Superintendent Ken Tappenden. It used the HOLMES police computer to track phone lines and organisers.',
    ],
    source: 'Ofcom (Kiss licence); Centreforce; Kent Online (via search, page now offline)',
    place: { position: [11.5, 0.97, -10.8], yaw: 0.4 },
  },
  {
    id: 'jack', zone: 2, kind: 'record', lens: 'Aesthetics',
    title: '"Jack Your Body": the sound arrives',
    date: 'January 1987',
    body: [
      'Steve "Silk" Hurley\'s "Jack Your Body" was UK No. 1 for two weeks in January 1987. It is often called the first house No. 1, and the first No. 1 to sell mostly on 12-inch vinyl.',
      'In 1988 the British label 10 Records released "Techno! The New Dance Sound of Detroit", compiled by Neil Rushton from Birmingham. The album fixed the word "techno" in Britain.',
    ],
    source: 'Official Charts; RBMA interview with Neil Rushton',
    place: { position: [6.5, 0.012, -1.1], yaw: 0.7, lie: true },
  },
  {
    id: 'shoom', zone: 2, kind: 'flyer', lens: 'Identity',
    title: 'From Ibiza to a gym basement',
    date: 'Late 1987',
    body: [
      'In late August 1987, four London DJs, Paul Oakenfold, Danny Rampling, Nicky Holloway and Johnny Walker, went to Ibiza. At Amnesia, DJ Alfredo mixed house with pop and rock: the "Balearic" sound.',
      'Back home, Danny and Jenni Rampling opened Shoom in a gym basement on Southwark Street, for 250 to 300 people. Sources differ on the opening night: November or 5 December 1987.',
      'The writer Simon Reynolds calls Shoom and Spectrum "fraternization machines" that blurred class, race and sexuality: everyone on the same dance floor.',
    ],
    quote: { text: 'on E, it all made sense', who: 'Nicky Holloway, DJ (MN2S)' },
    source: 'MN2S; Red Bull; Skiddle; Museum of Youth Culture',
    place: { position: [3, 1.15, -0.21], yaw: Math.PI },
  },
  {
    id: 'smiley', zone: 3, kind: 'flyer', lens: 'Aesthetics',
    title: 'The smiley nobody wanted',
    date: '1963 → 1988',
    body: [
      'The smiley was designed by Harvey Ball in 1963 for an American insurance company, for $45.',
      'George Georgiou drew it on Shoom\'s flyer, tumbling down the page. It became the logo of acid house: on T-shirts, record sleeves and, for a week, in The Sun.',
    ],
    quote: { text: 'Danny insisted I use the Smiley-face symbol, which I wasn\'t that keen on', who: 'George Georgiou, flyer designer (Skiddle)' },
    source: 'Skiddle; RBMA',
    place: { position: [-8.2, 0.012, -4.4], yaw: -0.5, lie: true },
  },
  {
    id: 'tb303', zone: 3, kind: 'object', lens: 'Aesthetics',
    title: 'A machine nobody wanted',
    date: '1981 → 1988',
    body: [
      'Roland launched the TB-303 in 1981 as a bass machine for guitarists. About 10,000 were made before it was discontinued.',
      'Played "wrong", it makes the squelchy "acid" sound. Phuture\'s "Acid Tracks" (1987) fixed it. The word became a chant: D Mob\'s "We Call It Acieed" reached No. 3 in October 1988.',
      'The look matched the sound: baggy clothes for hot clubs, bandanas, tie-dye and smiley T-shirts.',
    ],
    source: 'Roland; Official Charts; Mixmag',
    place: { position: [-6.4, 0.012, -10.2], yaw: 0.3, lie: true },
  },
  {
    id: 'sun', zone: 4, kind: 'page', lens: 'Media',
    title: 'One week, two front pages',
    date: 'October 1988',
    body: [
      'On 12 October 1988 The Sun sold smiley T-shirts for £5.50 and called acid house "groovy and cool". On 19 October its headline was "Evil of Ecstasy". On 24 October The Post asked to "Ban this killer music".',
      'On 20 October DJ Steve Wright wore a smiley T-shirt on Top of the Pops. The BBC then stopped playing "We Call It Acieed".',
      'This U-turn is the clearest case of a moral panic in the story, and it pushed the government to act.',
    ],
    source: '909originals; VICE; Mixmag (reconstruction, not the original page)',
    place: { position: [0, 1.6, -11.86], yaw: 0 },
  },
  {
    id: 'thatcher', zone: 4, kind: 'document', lens: 'Impact',
    title: '"Drugs are not the main issue"',
    date: 'September – October 1989',
    body: [
      'In 1989 the orbital raves near the M25 drew thousands: 8,000 to 10,000 people at Sunrise\'s White Waltham hangar on 24 June (sources differ). The Home Office counted 223 acid house parties in London and the South East that year.',
      'On 6 September 1989 Margaret Thatcher wrote by hand that this "fashion" had to be prevented. In October, her own Policy Unit wrote that the real target was the organisers\' profits and the noise.',
      'The press said "drugs"; the state\'s own papers said "noise and money".',
    ],
    quote: { text: 'if this is a new \'fashion\' we must be prepared for it and preferably prevent such things from lasting', who: 'Margaret Thatcher, 6 September 1989' },
    source: 'National Archives PREM 19/2724 (summarised); Mixmag; borosix; Huck',
    place: { position: [-5, 1.35, 0.11], yaw: Math.PI },
  },
  {
    id: 'gildersome', zone: 5, kind: 'notice', lens: 'Impact',
    title: '836 arrests in one night',
    date: '1990',
    body: [
      'The Entertainments (Increased Penalties) Act 1990, a bill by Graham Bright MP, gave organisers "£20,000 or six months\' imprisonment, or both". It became law on 13 July 1990.',
      'Eight days later, on 21 July 1990, police arrested all 836 people at the Love Decade party in Gildersome, near Leeds: called the biggest mass arrest in UK history. Only about 8 were charged.',
    ],
    source: 'Hansard, 27 April 1990; legislation.gov.uk; The Guardian (via inkl)',
    place: { position: [15.6, 0.012, -1.2], yaw: -2.2, lie: true },
  },
  {
    id: 'castlemorton', zone: 5, kind: 'page', lens: 'Identity',
    title: 'A week on Castlemorton Common',
    date: '22 – 29 May 1992',
    body: [
      'The 1990 law killed the paid raves, so the parties became free. Sound systems like Spiral Tribe, Bedlam and Circus Warp travelled with New Age travellers.',
      'Over the bank holiday of May 1992, 20,000 to 40,000 people arrived on Castlemorton Common, in the Malvern Hills, for about a week of non-stop music. The local paper ran "NEVER AGAIN!" on its front page. In Parliament, a minister reported 73 arrests and 74 cautions.',
    ],
    quote: { text: 'There was no way I\'m going in with riot shields', who: 'Chief Constable David Blakely (VICE)' },
    source: 'The Guardian (reprinted); VICE; Hansard, 29 June 1992',
    place: { position: [4, 0.012, -10.2], yaw: 2.6, lie: true },
  },
  {
    id: 'section63', zone: 6, kind: 'notice', lens: 'Impact',
    title: 'A law against a rhythm',
    date: '3 November 1994',
    body: [
      'Section 63 of the Criminal Justice and Public Order Act targets an open-air gathering of 100 or more people with amplified music at night. Britain became the country that defined a music genre in law to ban it.',
      'Police could also act against 2 people preparing a rave, or 10 waiting for one. Penalty: up to 3 months in prison and/or a fine.',
      'In 2004 the threshold was lowered to 20 people in England and Wales. The law is still in force.',
    ],
    quote: { text: '"music" includes sounds wholly or predominantly characterised by the emission of a succession of repetitive beats', who: 'Criminal Justice and Public Order Act 1994, s.63' },
    source: 'legislation.gov.uk (s.63 as enacted and current)',
    place: { position: [16.85, 1.55, -3.4], yaw: -Math.PI / 2 },
  },
  {
    id: 'antiep', zone: 6, kind: 'record', lens: 'Media',
    title: 'Music answers back',
    date: '1994',
    body: [
      'Autechre\'s "Anti" EP (Warp, September 1994) carried a warning sticker: two tracks "contain repetitive beats"; a third, "Flutter", is programmed so that no bars contain identical beats. Proceeds went to the civil-liberties group Liberty.',
      'Orbital\'s protest track "Are We Here? (Criminal Justice Bill?)" is four minutes of silence.',
      'In the streets, Kill the Bill marches grew all year: up to 100,000 people on 9 October 1994.',
    ],
    source: 'VICE; Wikipedia; The Spectator, October 1994',
    place: { position: [8.6, 0.17, -0.75], yaw: Math.PI },
  },
];

/** The last room, unlocked at dawn when all archives are found. */
export const DAWN = {
  title: 'How rave changed the UK',
  thesis: 'The state tried to stop rave in a field, and it came back as an industry, a genre family, a protest movement and a national heritage.',
  points: [
    ['Society', 'Classes, races, regions and sexualities danced together. Its first big room was Heaven, a gay club.'],
    ['Music', 'New British genres: hardcore, jungle, UK garage, dubstep and grime. The Prodigy had seven UK No. 1 albums.'],
    ['Media', 'Pirates became legal: Kiss FM in 1990. BBC Radio 1 launched the Essential Mix in 1993.'],
    ['Economy', 'The scene was worth £1-2 billion a year in 1993. UK electronic music: £2.47 billion in 2025.'],
    ['Law', 'Britain legislated against a music in 1990 and 1994. Since 2004, 20 people and repetitive beats are enough.'],
    ['Politics', 'Kill the Bill (1994) led to road protests and Reclaim the Streets (1995).'],
    ['Design', 'Flyers, the smiley and rave fashion entered museums: the V&A holds Joe Bloggs jeans.'],
  ],
  today: 'In 2025 the UK had 823 nightclubs left, 36% fewer than in 2020.',
  sources: [
    'legislation.gov.uk: Criminal Justice and Public Order Act 1994, s.63; Entertainments (Increased Penalties) Act 1990',
    'Hansard: 8 Nov 1989, 27 Apr 1990, 29 Jun 1992, 11 Jan 1994',
    'National Archives PREM 19/2724 (summarised)',
    'Museum of Youth Culture: Acid House, 90s Rave (Simon Reynolds), Concrete Circles',
    'Official Charts; Ofcom; V&A; Music Week',
    'Mixmag; VICE; Red Bull Music Academy; Skiddle; MN2S; 909originals; The Guardian; The Spectator',
    '3D models: Sketchfab (CC BY, see credits) and Poly Haven (CC0). Music: original loop, synthesised in the browser.',
  ],
};
