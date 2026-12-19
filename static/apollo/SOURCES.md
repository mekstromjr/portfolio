# Apollo screen set: sources

Files and facts behind the Apollo screen set (static/mocr.js). NASA material is in the public domain.

What the wall and consoles show in the Apollo set follows two research passes (December 2026): the MOCR 2 front wall had five
screens (two 10x10 ft on the left wing, a 10x20 ft plotting display and a 10x10 ft screen in the center, one 10x10 ft on the
right wing) and nine clock panels; console CRTs showed numbered TV display formats. Main references: earlyspaceflight.nl's MOCR
pages (citing Philco PHO-FAM001 and PHO-TR155), NASA's Apollo MCC restoration page, Ars Technica's 2019 console tour, and the
NASA photographs S71-41357, S68-56007, S69-26301, S69-59525, S69-39593 and S69-34314.

## The broadcast

| File | What it is | Source |
|---|---|---|
| apollo13-tv.mp4 | Apollo 13's fourth TV transmission (NASA's catalog number for photo S70-35139, taken during it), from the lunar module Aquarius: GET 055:14 to 055:46:30, 02:27 GMT on day 104 (14 April 1970). 32 min 4 s, re-encoded to 320x238, 12 fps, no audio. The source's opening slate ("APOLLO 13 LM TOUR GMT 104:02:27") and closing black are trimmed. | Internet Archive item Apollo-13_TV-Transmission-LM-Tour, uploaded by NASA JSC (Apollo 13 Resource Reel, 2020) |
| apollo13-tv-poster.webp | A frame from the same file, shown until the video plays. | as above |
| world.json | Land outlines for the center screen's world map: Natural Earth 1:110m land without Antarctica, as [lon, lat] rings. The ground tracks under it are computed from Apollo 13's parking orbit (32.5 degrees, about 88 minutes) and the station marks are MSFN sites by call letters. Not a NASA source; lakes and inland seas are not cut out. | Natural Earth, ne_110m_land (public domain), https://www.naturalearthdata.com |

Times: NASA SP-4029, Apollo 13 timeline: https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_13h_Timeline.htm
The room during this broadcast: NASA photo S70-35139.

## The consoles during the broadcast

Each console's two monitors are set in build.py (CONSOLE_DISPLAYS), with a basis for each: "documented" (a source
shows it at this moment), "named" (a source names the display at that position on Apollo 13), or "typical" (the record
is silent, so a display that fits the job then). Console tubes are drawn monochrome, light on dark, as in photo
S70-35139, taken during this broadcast. Eight of the 20 consoles carry the spacecraft TV on one tube, as in that
photo and S69-26301, and never two side by side in a bank: no photo shows neighbours both on it.

| File | What it is | Source |
|---|---|---|
| eecom-0518.webp | EECOM display 0518, CSM EPS HIGH DENSITY, at GET 055:46:53 | Report of Apollo 13 Review Board, Appendix B, Figure B7-8 (NTRS 19700078726) |
| eecom-0613.webp | EECOM display 0613, CSM ECS-CRYO TAB, at GET 055:46:53 | same, Figure B7-9 |

Other references: the White Team roster (Review Board, Appendix B); the Apollo 13 Mission Operations Report (network
log, INCO look angle displays, site status); the Apollo 13 Flight Journal, day 3 (broadcast timeline, PAO range
readout); NASA TN D-7685 (console hardware); display numbers and titles from the Apollo 13 format list on
earlyspaceflight.nl.

## The front screens, the clocks and the DSKY

What each front screen's "About this screen" view says, the clock band, and the DSKY's caption in the Apollo set.
Where a source is secondary or a detail is inferred, the page says so.

- Projection: rear projection from the "Bat Cave" behind the wall; a seven-projector plotter (one background
  slide, two spotting and four scribing projectors, xenon lamps) and video projectors. HAER TX-109-C, pp. 16-17
  (https://www.nasa.gov/wp-content/uploads/2025/09/apollomc-habshaer.pdf); Skudlarek, NTRS 19900011346. Eidophor
  projectors: NASA, Apollo MCC restoration (https://www.nasa.gov/johnson/history/apollo-mcc-restoration/).
- Group displays and the video switching matrix: Hoover, NASA TN D-7685 (NTRS 19740015284); Sullivan and Burbank,
  NASA TN D-8316 (NTRS 19760024152). Who could change them (AFLIGHT and O&P): earlyspaceflight.nl, MOCR group
  displays, a secondary source citing Philco PHO-FAM001.
- The plotting display during translunar coast showed mission progress: Hoover, TN D-7685, printed p. 7. The
  acquisition circles around the stations are this model's addition; they aren't legible in S70-35139.
- Television: color camera on Apollo 13's translunar coast, Coan, NASA TN D-7476 (NTRS 19740002701); Goldstone to
  Houston by microwave and color conversion in Houston, Bill Wood, "Apollo Television"
  (https://apollojournals.org/alsj/ApolloTV-Acrobat7.pdf, for Apollo 10 and 11; Apollo 13 assumed the same).
- Broadcast: NASA catalogs this as Apollo 13's fourth TV transmission (S70-35139 caption). Picture at about
  055:14:36, closed at 055:46:30; the photo falls about 055:36 (Apollo 13 Flight Journal, day 3, "Before the Storm").
- Clocks: GET and GMT from launch at 19:13:03 GMT, 11 April 1970. The two event timers at 000:00:00 are read from
  S70-35139. Lunar orbit insertion planned at 077:25 and splashdown at 241:04 (Apollo 13 press kit); the fourth
  midcourse correction at LOI minus 5 hours, about 072:25 (press kit, derived); crew rest from 061:00 (Apollo 13
  Mission Report, MSC-02680). Which timers the band actually showed, and in what order, isn't documented.
- DSKY: two in the command module, one in the lunar module; Houston watched the computer by telemetry and loaded it
  by uplink (Goodman, AIAA 2009-6455, NTRS 20090026451; Flight Journal day 3). LM power was off from 054:59, before
  the broadcast (Mission Report), so its DSKY was dark. No console in the room had a DSKY.
