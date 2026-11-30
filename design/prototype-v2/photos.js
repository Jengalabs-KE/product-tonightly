/* Photo stand-ins. Free-licence Unsplash photos, hotlinked (nothing is stored in the repo).
   They stand in for venue-claimed, partner and user photos (docs/product/08-places-data-plan.md).
   Venue names and people are made up; the photos are not of those places or people.
   Rules for grade, scrim, crops and the "no photo yet" fallback: PHOTO-DIRECTION.md. */
const UNSPLASH = id => `https://images.unsplash.com/photo-${id}`;
const PHOTOS = {
  // places
  saffron: { id: '1552960226-639240203497', page: 'https://unsplash.com/photos/8l_RuuZrOyY', what: 'Saffron Yard (dining room)' },
  saffronFood: { id: '1676300184761-92585b329535', page: 'https://unsplash.com/photos/Hk_1JZc7xMc', what: 'Saffron Yard (skewers)' },
  saffronDish: { id: '1626920370508-cf4d8f916448', page: 'https://unsplash.com/photos/KEmgWXjxDok', what: 'Saffron Yard (dish)' },
  saffronRoom: { id: '1653259038915-7cf0b7a4dd6c', page: 'https://unsplash.com/photos/1-IeBcvLUQ4', what: 'Saffron Yard (window table)' },
  lantern: { id: '1573047330199-9a915400744f', page: 'https://unsplash.com/photos/dwfxic8nAQ8', what: 'Lantern House rooftop' },
  lantern2: { id: '1695128751971-b3b050b5e13e', page: 'https://unsplash.com/photos/XEylNSZ3vEU', what: 'Lantern House (evening)' },
  kanzi: { id: '1758165532022-a68f291317ba', page: 'https://unsplash.com/photos/FrLPeW1urbQ', what: 'Kanzi Rooftop' },
  skyline: { id: '1653259038915-7cf0b7a4dd6c', page: 'https://unsplash.com/photos/1-IeBcvLUQ4', what: 'Skyline Terrace' },
  mercato: { id: '1792802966794-4555a7e96e31', page: 'https://unsplash.com/photos/YxhRB1SKJpU', what: 'Mercato Verde' },
  kiko: { id: '1591274014221-36d4fe45f4a5', page: 'https://unsplash.com/photos/qoTrbsv-Zzo', what: "Kiko's Kitchen" },
  ember: { id: '1764397514672-63b1a7a79110', page: 'https://unsplash.com/photos/FrWT5qiCkWE', what: 'Ember & Ash grill' },
  bean: { id: '1685439182295-600f6735d155', page: 'https://unsplash.com/photos/iWFEpgk_5Hc', what: 'Bean & Bloom brunch' },
  thornhill: { id: '1670710028442-06a2df4bdf85', page: 'https://unsplash.com/photos/4h9Ffh6aawI', what: 'Thornhill Gardens brunch' },
  copper: { id: '1758247706694-7830caadea8d', page: 'https://unsplash.com/photos/udPv6ANWQhU', what: 'The Copper Pot bar' },
  bar: { id: '1572116469696-31de0f17cc34', page: 'https://unsplash.com/photos/S6atLH5Rf0U', what: 'Bar lights' },
  cocktail: { id: '1470337458703-46ad1756a187', page: 'https://unsplash.com/photos/dmkmrNptMpw', what: 'Cocktail' },
  // events
  sundowner: { id: '1783882509948-2f8cd8722a22', page: 'https://unsplash.com/photos/EIcsv2LROC4', what: 'Afro House Sundowner' },
  openmic: { id: '1718182147550-5d6f9208432d', page: 'https://unsplash.com/photos/r8MV31BKCkc', what: 'Laugh Lab open mic' },
  jazz: { id: '1779804174072-893cabdf7c5d', page: 'https://unsplash.com/photos/Kd8va9cMNB4', what: 'Jazz on the Terrace' },
  salsa: { id: '1752850435662-9c7a8e6907fd', page: 'https://unsplash.com/photos/gewHcqzTYSg', what: 'Salsa social' },
  // groups
  crew: { id: '1699730148132-1409a3728479', page: 'https://unsplash.com/photos/jlXtAvGx_hg', what: 'Friends at dinner' },
  crew2: { id: '1752851200063-e45bf826898d', page: 'https://unsplash.com/photos/Hv3hEanqyKg', what: 'Friends at an event' },
  crew3: { id: '1466978913421-dad2ebd01d17', page: 'https://unsplash.com/photos/E6HjQaB7UEA', what: 'Table from above' },
  cheers: { id: '1568644396922-5c3bfae12521', page: 'https://unsplash.com/photos/bTN-zKFy9uA', what: 'Cheers' },
};
/* made-up people, stand-in portraits */
const PEOPLE = {
  Amani: '1522529599102-193c0d76b5b6', Wanjiru: '1757649734013-705dd6456c02', Kamau: '1784651989032-b55410f21e52',
  Brian: '1654155427842-a4a249bf693e', Achieng: '1589156191108-c762ff4b96ab', Zara: '1770419252442-1485fd76cdb2',
  Dev: '1605980776566-0486c3ac7617', Otieno: '1587064712555-6e206484699b', Halima: '1593351799227-75df2026356b',
  Nia: '1632765854612-9b02b6ec2b15', Imani: '1767884022291-3c4f75cd7833', Liam: '1767392060677-bb61631f538d',
  Sami: '1570158268183-d296b2892211',
};
const photoURL = (key, w = 400, h = 500) => `${UNSPLASH(PHOTOS[key].id)}?w=${w * 2}&h=${h * 2}&fit=crop&q=60&auto=format`;
const faceURL = (name, s = 40) => PEOPLE[name] ? `${UNSPLASH(PEOPLE[name])}?w=${s * 3}&h=${s * 3}&fit=crop&crop=faces&q=60&auto=format` : '';
