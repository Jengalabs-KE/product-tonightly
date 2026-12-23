/**
 * Sites the page reader never asks for anything. MADE BY services/discovery (`python -m discovery.reader_list`):
 * do not edit. Change discovery's own lists and run that again; its tests fail when this file differs.
 *
 * An entry covers its sub-domains. "name.*" is that name on any country domain; "host/path" is that path only.
 */
export const NEVER_READ_SITES: readonly string[] = [
  // ticketsasa: held until a yes
  'ticketsasa.com',
  // mookh: held until a yes
  'mookh.com',
  // quicket: held until a yes
  'quicket.co.ke',
  'quicket.com',
  // hustlesasa: never read
  'hustlesasa.com',
  'hustle.events',
  // eventbrite: never read
  'eventbrite.*',
  // meetup: never read
  'meetup.com',
  // facebook: never read
  'facebook.com',
  'fb.com',
  'fb.me',
  // instagram: never read
  'instagram.com',
  // tiktok: never read
  'tiktok.com',
  // google: never read
  'google.*/maps',
  'maps.google.*',
  'g.page',
  'maps.app.goo.gl',
  'goo.gl/maps',
  // reddit: never read
  'reddit.com',
  'redd.it',
  // madfun: never read
  'madfun.com',
  // myjiji: never read
  'myjiji.co.ke',
  'myjiji.com',
  'myjijievents.com',
  'myjijiglobal.com',
  // allevents: never read
  'allevents.in',
  // kenyabuzz: never read
  'kenyabuzz.com',
  // eatout: never read
  'eatout.co.ke',
  'nairobirestaurantweek.co.ke',
  // eatapp: never read
  'eatapp.co',
  // luma: its pages are never read
  'lu.ma',
  'luma.com',
  'api.lu.ma',
  // social platforms: official API only
  'x.com',
  'twitter.com',
  'threads.net',
  'threads.com',
  'linkedin.com',
  'snapchat.com',
  'whatsapp.com',
  'wa.me',
  // official API hosts: never a page
  'graph.facebook.com',
  'graph.instagram.com',
  'open.tiktokapis.com',
  'www.eventbriteapi.com',
  'oauth.reddit.com',
  // nairobi: held in the city config or its venue list
  'eventbriteapi.com',
  'westgate.co.ke',
];
