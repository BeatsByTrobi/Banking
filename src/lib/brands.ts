// Well-known merchants admins can book onto a player's account.
//
// Logos are the CC0 glyphs from simple-icons (https://simpleicons.org). Brands
// simple-icons doesn't carry get a monogram in their brand colour. The names and
// logos are trademarks of their owners and are used here only to make play-money
// statements look familiar; no real company is involved.

import {
  siAirbnb, siAlbertheijn, siAliexpress, siAppstore, siApple, siApplemusic, siAppletv, siBookingdotcom, siBunq, siBurgerking, siCarrefour,
  siDeliveroo, siDiscord, siDuolingo, siEasyjet, siEbay, siEpicgames, siEtsy, siGoogle, siGoogleplay, siHbomax, siHandm, siIcloud, siIkea,
  siInstagram, siKfc, siKlarna, siKlm, siLidl, siMcdonalds, siMediamarkt, siNederlandsespoorwegen, siNetflix, siNike, siPatreon, siPaypal,
  siPicnic, siPlaystation, siRevolut, siRoblox, siRyanair, siSamsung, siShell, siSnapchat, siSpotify, siStarbucks, siSteam, siTacobell,
  siTesla, siTicketmaster, siTiktok, siTinder, siTwitch, siUber, siUbereats, siUniqlo, siVinted, siVodafone, siWise, siYoutube, siZalando,
  siZara, siZiggo, siAdidas, siExpedia,
} from 'simple-icons'
import type { Category, IconKey } from '../data/types'

export interface Brand {
  id: string
  name: string
  /** Background colour of the badge (hex, with #). */
  color: string
  category: Category
  /** Fallback line icon. */
  icon: IconKey
  group: BrandGroup
  /** SVG path on a 24×24 grid, when simple-icons has the logo. */
  path?: string
  /** Letters shown when there is no logo. */
  mono?: string
}

export type BrandGroup = 'Tech & subscriptions' | 'Shopping' | 'Groceries' | 'Food & drink' | 'Transport & travel' | 'Bills' | 'Money' | 'Going out'

type Icon = { title: string; hex: string; path: string }
const logo = (id: string, si: Icon, category: Category, icon: IconKey, group: BrandGroup, name = si.title, color = `#${si.hex}`): Brand => ({ id, name, color, category, icon, group, path: si.path })
const mono = (id: string, name: string, color: string, category: Category, icon: IconKey, group: BrandGroup, letters?: string): Brand => ({ id, name, color, category, icon, group, mono: letters ?? name.replace(/[^A-Za-z0-9]/g, '').slice(0, 1).toUpperCase() })

const T: BrandGroup = 'Tech & subscriptions'
const S: BrandGroup = 'Shopping'
const G: BrandGroup = 'Groceries'
const F: BrandGroup = 'Food & drink'
const TR: BrandGroup = 'Transport & travel'
const B: BrandGroup = 'Bills'
const M: BrandGroup = 'Money'
const O: BrandGroup = 'Going out'

export const BRANDS: Brand[] = [
  // Tech & subscriptions
  logo('apple', siApple, 'shopping', 'laptop', T),
  logo('appstore', siAppstore, 'entertainment', 'gamepad', T, 'App Store'),
  logo('icloud', siIcloud, 'bills', 'laptop', T, 'iCloud+'),
  logo('applemusic', siApplemusic, 'entertainment', 'music', T),
  logo('appletv', siAppletv, 'entertainment', 'tv', T, 'Apple TV+'),
  logo('google', siGoogle, 'bills', 'laptop', T),
  logo('googleplay', siGoogleplay, 'entertainment', 'gamepad', T),
  logo('youtube', siYoutube, 'entertainment', 'tv', T, 'YouTube Premium'),
  logo('netflix', siNetflix, 'entertainment', 'tv', T),
  logo('spotify', siSpotify, 'entertainment', 'music', T),
  logo('hbomax', siHbomax, 'entertainment', 'tv', T, 'HBO Max'),
  mono('disneyplus', 'Disney+', '#113CCF', 'entertainment', 'tv', T, 'D+'),
  mono('amazon', 'Amazon', '#FF9900', 'shopping', 'cart', T, 'a'),
  mono('primevideo', 'Prime Video', '#00A8E1', 'entertainment', 'tv', T, 'pv'),
  mono('microsoft', 'Microsoft', '#00A4EF', 'shopping', 'laptop', T, 'MS'),
  mono('xbox', 'Xbox', '#107C10', 'entertainment', 'gamepad', T, 'X'),
  logo('playstation', siPlaystation, 'entertainment', 'gamepad', T),
  mono('nintendo', 'Nintendo', '#E60012', 'entertainment', 'gamepad', T, 'N'),
  logo('steam', siSteam, 'entertainment', 'gamepad', T),
  logo('epicgames', siEpicgames, 'entertainment', 'gamepad', T),
  logo('roblox', siRoblox, 'entertainment', 'gamepad', T),
  logo('samsung', siSamsung, 'shopping', 'laptop', T),
  logo('twitch', siTwitch, 'entertainment', 'tv', T),
  logo('discord', siDiscord, 'entertainment', 'gamepad', T, 'Discord Nitro'),
  logo('duolingo', siDuolingo, 'bills', 'graduation', T),
  logo('patreon', siPatreon, 'entertainment', 'gift', T),
  logo('tinder', siTinder, 'entertainment', 'gift', T),
  logo('snapchat', siSnapchat, 'entertainment', 'gift', T, 'Snapchat+'),
  logo('tiktok', siTiktok, 'shopping', 'cart', T, 'TikTok Shop'),
  logo('instagram', siInstagram, 'entertainment', 'gift', T),
  mono('chatgpt', 'ChatGPT Plus', '#10A37F', 'bills', 'laptop', T, 'AI'),

  // Shopping
  mono('bol', 'bol', '#0000A4', 'shopping', 'cart', S, 'bol'),
  mono('coolblue', 'Coolblue', '#0090E3', 'shopping', 'laptop', S, 'C'),
  logo('mediamarkt', siMediamarkt, 'shopping', 'laptop', S),
  logo('zalando', siZalando, 'shopping', 'shirt', S),
  logo('hm', siHandm, 'shopping', 'shirt', S, 'H&M'),
  logo('zara', siZara, 'shopping', 'shirt', S),
  logo('uniqlo', siUniqlo, 'shopping', 'shirt', S),
  logo('nike', siNike, 'shopping', 'shirt', S),
  logo('adidas', siAdidas, 'shopping', 'shirt', S),
  mono('primark', 'Primark', '#00AFDB', 'shopping', 'shirt', S, 'P'),
  logo('ikea', siIkea, 'shopping', 'home', S),
  mono('action', 'Action', '#E30613', 'shopping', 'basket', S, 'A'),
  mono('hema', 'HEMA', '#E30613', 'shopping', 'basket', S, 'H'),
  mono('kruidvat', 'Kruidvat', '#E2001A', 'shopping', 'basket', S, 'K'),
  logo('aliexpress', siAliexpress, 'shopping', 'cart', S),
  mono('temu', 'Temu', '#FB7701', 'shopping', 'cart', S, 'T'),
  mono('shein', 'SHEIN', '#000000', 'shopping', 'shirt', S, 'S'),
  logo('vinted', siVinted, 'shopping', 'shirt', S),
  logo('ebay', siEbay, 'shopping', 'cart', S),
  logo('etsy', siEtsy, 'shopping', 'gift', S),

  // Groceries
  logo('albertheijn', siAlbertheijn, 'groceries', 'basket', G),
  mono('jumbo', 'Jumbo', '#FFD200', 'groceries', 'basket', G, 'J'),
  logo('lidl', siLidl, 'groceries', 'basket', G),
  mono('aldi', 'ALDI', '#00005F', 'groceries', 'basket', G, 'A'),
  logo('picnic', siPicnic, 'groceries', 'basket', G),
  logo('carrefour', siCarrefour, 'groceries', 'basket', G),

  // Food & drink
  logo('mcdonalds', siMcdonalds, 'restaurants', 'utensils', F, 'McDonald’s', '#DA291C'),
  logo('burgerking', siBurgerking, 'restaurants', 'utensils', F),
  logo('kfc', siKfc, 'restaurants', 'utensils', F),
  logo('tacobell', siTacobell, 'restaurants', 'utensils', F),
  mono('dominos', 'Domino’s', '#006491', 'restaurants', 'pizza', F, 'D'),
  logo('starbucks', siStarbucks, 'restaurants', 'coffee', F),
  logo('ubereats', siUbereats, 'restaurants', 'utensils', F),
  logo('deliveroo', siDeliveroo, 'restaurants', 'utensils', F),
  mono('thuisbezorgd', 'Thuisbezorgd.nl', '#FF8000', 'restaurants', 'utensils', F, 'T'),

  // Transport & travel
  logo('uber', siUber, 'transport', 'taxi', TR),
  mono('bolt', 'Bolt', '#34D186', 'transport', 'taxi', TR, 'B'),
  logo('ns', siNederlandsespoorwegen, 'transport', 'train', TR, 'NS'),
  logo('shell', siShell, 'transport', 'car', TR),
  logo('tesla', siTesla, 'transport', 'car', TR),
  logo('klm', siKlm, 'travel', 'plane', TR),
  logo('ryanair', siRyanair, 'travel', 'plane', TR),
  logo('easyjet', siEasyjet, 'travel', 'plane', TR),
  mono('transavia', 'Transavia', '#00B140', 'travel', 'plane', TR, 'T'),
  logo('booking', siBookingdotcom, 'travel', 'bed', TR),
  logo('airbnb', siAirbnb, 'travel', 'bed', TR),
  logo('expedia', siExpedia, 'travel', 'plane', TR),

  // Bills
  logo('vodafone', siVodafone, 'bills', 'wifi', B),
  mono('kpn', 'KPN', '#00C300', 'bills', 'wifi', B, 'KPN'),
  logo('ziggo', siZiggo, 'bills', 'wifi', B),
  mono('basicfit', 'Basic-Fit', '#F37021', 'bills', 'dumbbell', B, 'BF'),

  // Money
  logo('paypal', siPaypal, 'transfers', 'wallet', M),
  logo('revolut', siRevolut, 'transfers', 'wallet', M),
  logo('bunq', siBunq, 'transfers', 'wallet', M),
  logo('wise', siWise, 'transfers', 'wallet', M),
  logo('klarna', siKlarna, 'shopping', 'wallet', M),
  mono('ing', 'ING', '#FF6200', 'transfers', 'wallet', M, 'ING'),
  mono('rabobank', 'Rabobank', '#000099', 'transfers', 'wallet', M, 'R'),
  mono('tikkie', 'Tikkie', '#4D3BE0', 'transfers', 'wallet', M, 'T'),

  // Going out
  logo('ticketmaster', siTicketmaster, 'entertainment', 'film', O),
  mono('pathe', 'Pathé', '#FFC800', 'entertainment', 'film', O, 'P'),
]

export const BRAND_GROUPS: BrandGroup[] = ['Tech & subscriptions', 'Shopping', 'Groceries', 'Food & drink', 'Transport & travel', 'Bills', 'Money', 'Going out']

const byId = new Map(BRANDS.map((b) => [b.id, b]))
export const brandById = (id?: string | null) => (id ? byId.get(id) : undefined)

/** Dark text/glyph on light brand colours, white on dark ones. */
export function brandInk(color: string) {
  const n = parseInt(color.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? '#111111' : '#ffffff'
}

/** Default line icon for a category, for custom merchants. */
export const CATEGORY_ICON: Partial<Record<Category, IconKey>> = {
  groceries: 'basket', restaurants: 'utensils', transport: 'train', shopping: 'cart', entertainment: 'film', bills: 'zap', travel: 'plane',
  housing: 'home', transfers: 'user', income: 'briefcase', topup: 'plus', exchange: 'exchange', savings: 'piggy', casino: 'spade',
}
