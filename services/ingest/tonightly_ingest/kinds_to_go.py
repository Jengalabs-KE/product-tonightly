"""Every kind of place that our sources and our own lists know, and what it says for the going-out rule (going_out.py).

  GO     plainly a place to go: a name alone hides none of these, a person looks.
  VAGUE  could be either: a hall, a hostel, a library, flats to let. The name decides.
  NOT    plainly no place to go: an office, a shop, a clinic, a school. The name decides here as well; most of these are
         not shown anyway.

Written as categories.py and the loaders write them, in the rule's own form (going_out.kind_key). A test holds that each
kind in the loaders' tables is here. A kind that is not (the open sources have some two thousand) is read by its words:
going_out.CLEAR_KIND.
"""

from __future__ import annotations

GO, VAGUE, NOT = "go", "vague", "not"

# An internet cafe is under "cafe" for a vendor: a name alone never hid one, and does not now.
_GO = """
restaurant casual_eatery fast_food_restaurant fast_food food_truck_stand food_truck food_stand food_court
food_and_drink dining_and_drinking buffet_restaurant steakhouse pizzeria nyama_choma family_restaurant street_food
brunch pop_up cafe internet_cafe coffee_shop cafe_coffee_and_tea_house tea_room bakery dessert_shop ice_cream_shop
ice_cream ice_cream_parlor smoothie_juice_bar juice_bar bubble_tea_shop non_alcoholic_beverage_venue
alcoholic_beverage_venue bar pub gastropub beer_bar beer_garden biergarten brewery distillery winery cocktail_bar
wine_bar sports_bar dive_bar hotel_bar craft_beer rooftop rooftop_bar rooftop_restaurant lounge hotel_lounge
hookah_bar hookah_lounge cigar_lounge club dance_club night_club nightclub dance nightlife_spot karaoke karaoke_venue
karaoke_box karaoke_bar comedy comedy_club live_music live_music_venue music_venue concert_venue concert_hall
jazz_and_blues_venue jazz_club stadium_arena stadium arena amphitheater fairgrounds festival festival_ground
circus_venue race_track racetrack theatre theater theatre_venue performing_arts_venue movie_theater cinema
drive_in_theater museum art_museum art_gallery gallery cultural_center cultural_centre arts_centre
arts_and_crafts_center monument sculpture_statue castle palace viewpoint attraction amusement_park theme_park
amusement_attraction water_park zoo aquarium animal_attraction wildlife_sanctuary planetarium arcade amusement_arcade
gaming_venue escape_room escape_game bowling_alley miniature_golf_course miniature_golf mini_golf_course go_kart_club
go_kart_track laser_tag paintball trampoline_park kids_play skating_rink ice_skating_rink ice_rink roller_skating_rink
skate_park park dog_park garden botanical_garden forest hiking_trail recreational_trail_or_path farmers_market market
marketplace flea_market shopping_center spa day_spa health_spa sauna massage_therapy meditation_center retreat gym
gym_and_studio fitness_studio fitness_centre yoga_studio golf_course sport_or_recreation_club dancing_school
cooking_school hotel motel inn resort lodge campground camp_site rv_park day_pass national_park nature_reserve
nature_preserve beach lake waterfall mountain cave convention_center exhibition_center exhibition_centre expo_hall
"""
_VAGUE = """
event_venue events_venue event_space event meetup_space banquet_hall auditorium conference_center conference_centre
arts_and_entertainment sports_and_recreation historic_site historic_sites historical_site historic_and_protected_site
library playground swimming_pool sport_or_fitness_facility sports_centre sports_ground wellness_service lodging hostel
guest_house guesthouse bed_and_breakfast service_apartment service_apartments serviced_apartment serviced_apartments
apartment vacation_rental holiday_rental holiday_rental_home holiday_home private_lodging self_catering_accommodation
cabin chalet cottage staycation outside
"""
_NOT = """
everyday other office corporate_office coworking coworking_space business_center business_centre airport_lounge
psychic_advising sport_league sport_team choir sport_field sport_court soccer_field hair_salon barber dentist
dental_clinic pharmacy bank atm gas_station fuel supermarket grocery_store convenience_store school university college
kindergarten hospital medical_clinic clinic doctors place_of_worship church church_cathedral mosque car_dealer
car_wash auto_repair parking post_office police townhall bureau_de_change money_transfer real_estate_agent lawyer
accountant tour_operator travel_agency casino casinos gambling adult_gaming_centre betting betting_center
betting_centre betting_shop off_track_betting bookmaker bookmakers lottery lottery_vendor lottery_retailer
adult_entertainment adult_entertainment_venue strip_club strip_clubs stripclub gentlemens_club
"""

KINDS: dict[str, str] = {k: says for says, text in ((GO, _GO), (VAGUE, _VAGUE), (NOT, _NOT)) for k in text.split()}
