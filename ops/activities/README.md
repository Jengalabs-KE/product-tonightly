# Nairobi things to do

`nairobi.csv` is a list of 120 things to do in and around Nairobi, day and night. Facts only, in our own words.

## Columns
title, kind, area, place_name, day_parts (morning, afternoon, sundowner, evening, late; joined with `;`), how_long_hours, price_band (free, under_1000, 1000_to_5000, over_5000; KES a head), booking (walk_in or link), indoor_outdoor, weather_matters, group_size, age_limit, good_with_kids, free, open_rule, source_url, checked_on, confidence.

## Read this before using the rows
- This first pass was written without fetching any page. `checked_on` is empty and `confidence` is 0.3 on every row.
- `source_url` is the operator's own page where one is known (parks, museums, named venues), otherwise an open reference page (Wikivoyage) for the place or area. Generic rows ("Pottery class", "Escape room") point at the Nairobi Wikivoyage page and need a named operator.
- Prices, hours and group sizes are rough bands, not quotes.
- A person spot-checks each row against its source, fills `checked_on`, and raises `confidence`, before the row is loaded.
- Data rule: logged-out public pages and open data only; never copy descriptions or price lists.
