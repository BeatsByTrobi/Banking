import {
  ArrowLeftRight, Crosshair, Fish, ScrollText, CircleDot, Cherry, HandCoins, Spade, Wallet, BedDouble, Bike, BookOpen, Briefcase, CarFront, CarTaxiFront, Clapperboard, Coffee, Coins, CupSoda, Disc3,
  Dumbbell, Gamepad2, Gift, GraduationCap, Headphones, House, Laptop, Music, PiggyBank, Pizza, Plane, Plus, Shirt,
  ShoppingBasket, ShoppingCart, Target, TrainFront, TreePalm, TrendingUp, Tv, Umbrella, User, UtensilsCrossed, Wifi, Zap,
  type LucideIcon,
} from 'lucide-react'
import type { Currency, IconKey, Transaction } from '../data/types'
import { SYMBOL } from '../lib/format'
import { brandById, brandInk, type Brand } from '../lib/brands'
import { Avatar } from './ui'

export const ICONS: Record<IconKey, LucideIcon> = {
  basket: ShoppingBasket, cart: ShoppingCart, coffee: Coffee, utensils: UtensilsCrossed, pizza: Pizza, train: TrainFront,
  taxi: CarTaxiFront, shirt: Shirt, headphones: Headphones, book: BookOpen, film: Clapperboard, gamepad: Gamepad2, zap: Zap,
  wifi: Wifi, tv: Tv, music: Music, dumbbell: Dumbbell, home: House, briefcase: Briefcase, plane: Plane, bed: BedDouble,
  bike: Bike, cup: CupSoda, disc: Disc3, plus: Plus, exchange: ArrowLeftRight, trend: TrendingUp, coin: Coins, user: User,
  palm: TreePalm, umbrella: Umbrella, laptop: Laptop, target: Target, car: CarFront, graduation: GraduationCap, gift: Gift,
  piggy: PiggyBank, benefit: HandCoins, spade: Spade, cherry: Cherry, roulette: CircleDot, wallet: Wallet, fish: Fish, crosshair: Crosshair, scroll: ScrollText,
}

/** A line icon in a neutral round well — used for merchants, vaults and scheduled payments. */
export function IconWell({ icon, size = 40 }: { icon: IconKey; size?: number }) {
  const Icon = ICONS[icon]
  return (
    <span className="icon-well" style={{ width: size, height: size }} aria-hidden>
      <Icon size={size >= 56 ? 24 : 18} />
    </span>
  )
}

/** Currency symbol in a small neutral disc — replaces flag emoji, which render inconsistently. */
export function CurrencyBadge({ currency, size = 24 }: { currency: Currency; size?: number }) {
  return (
    <span className="currency-badge" style={{ width: size, height: size, fontSize: size * 0.5 }} aria-hidden>
      {SYMBOL[currency]}
    </span>
  )
}

/** A merchant's logo (or monogram) on its brand colour. */
export function BrandMark({ brand, size = 40 }: { brand: Brand; size?: number }) {
  const glyph = Math.round(size * 0.48)
  const letters = brand.mono ?? ''
  return (
    <span className="brand-mark" style={{ width: size, height: size, background: brand.color, color: brandInk(brand.color) }} aria-hidden>
      {brand.path ? (
        <svg viewBox="0 0 24 24" width={glyph} height={glyph} fill="currentColor" focusable="false">
          <path d={brand.path} />
        </svg>
      ) : (
        <span style={{ fontSize: Math.round(size * (letters.length > 2 ? 0.28 : letters.length > 1 ? 0.34 : 0.44)) }}>{letters}</span>
      )}
    </span>
  )
}

/** The picture next to a transaction: brand logo, a person's initials, or a line icon. */
export function TxIcon({ t, size = 40 }: { t: Pick<Transaction, 'brand' | 'category' | 'icon' | 'title'>; size?: number }) {
  const brand = brandById(t.brand)
  if (brand) return <BrandMark brand={brand} size={size} />
  if (t.category === 'transfers') return <Avatar name={t.title} size={size} />
  return <IconWell icon={ICONS[t.icon] ? t.icon : 'wallet'} size={size} />
}
