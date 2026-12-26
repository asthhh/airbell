# Airbell

Plan outdoor school time around clean air. Airbell reads the hourly PM2.5 forecast for any city, shows it next to the school timetable, and finds the cleanest time for recess, PE and outdoor lessons.

![Airbell with the forecast for Almaty, 25 December 2026](docs/1-plan.png)

**Live:** https://asthhh.github.io/airbell/

**Who it is for:** teachers and school staff in cities with winter smog or wildfire smoke, and the children they look after.

## What it does

- Shows the hourly fine-dust forecast for three days next to the school day.
- Gives advice for each activity from its length, effort and the air at that time.
- Compares four options for one activity: as planned, the cleanest time, staying inside, and lighter games.
- Moves all activities to the cleanest times without overlaps. Activities can be locked.
- Scales the forecast to the school's own sensor.
- Prints a door sign for children in English, Russian or Kazakh.

## Run and test

Static site, no build step and no key: `python3 -m http.server` and open the address. Tests: `node --test`.

## Method and sources

| Part | Source |
|---|---|
| Hourly PM2.5 | [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api) (Copernicus CAMS), CC BY 4.0 |
| Colour bands | [US EPA air quality index, 2024](https://www.epa.gov/system/files/documents/2024-02/pm-naaqs-air-quality-index-fact-sheet.pdf) |
| Advice by length and effort | [Washington State Dept. of Health 334-332, May 2026](https://doh.wa.gov/sites/default/files/legacy/Documents/Pubs//334-332.pdf) |
| Breathing rates | [EPA Exposure Factors Handbook, Table 6-2](https://19january2021snapshot.epa.gov/sites/static/files/2015-06/documents/efh_highlights_chap6.pdf) |
| Outdoor dust that gets inside: 72% on average | [Gaffin et al., 2016, 136 US classrooms](https://pmc.ncbi.nlm.nih.gov/articles/PMC5340641) |

Dose = concentration × breathing rate × minutes. It compares plans and is not a medical measure.

## Limits

The forecast covers a wide area and can miss street-level smoke. Only PM2.5 is used, not ozone or other gases. The share of dust that gets inside differs between buildings. Airbell has not been tried in a school yet.

## Credits

Asadulla Yarulin, December 2026. Font: Golos Text (SIL OFL).
