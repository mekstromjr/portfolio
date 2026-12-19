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
| apollo13-tv.mp4 | Apollo 13's third TV transmission, from the lunar module Aquarius: GET 055:14 to 055:46:30, 02:27 GMT on day 104 (14 April 1970). 32 min 4 s, re-encoded to 320x238, 12 fps, no audio. The source's opening slate ("APOLLO 13 LM TOUR GMT 104:02:27") and closing black are trimmed. | Internet Archive item Apollo-13_TV-Transmission-LM-Tour, uploaded by NASA JSC (Apollo 13 Resource Reel, 2020) |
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
