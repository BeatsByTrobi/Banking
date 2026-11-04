import {
  ArrowLeftRight, Crosshair, Fish, ScrollText, CircleDot, Cherry, HandCoins, Spade, Wallet, BedDouble, Bike, BookOpen, Briefcase, CarFront, CarTaxiFront, Clapperboard, Coffee, Coins, CupSoda, Disc3,
  Dumbbell, Gamepad2, Gift, GraduationCap, Headphones, House, Laptop, Music, PiggyBank, Pizza, Plane, Plus, Shirt,
  ShoppingBasket, ShoppingCart, Target, TrainFront, TreePalm, TrendingUp, Tv, Umbrella, User, UtensilsCrossed, Wifi, Zap,
  type LucideIcon,
} from 'lucide-react'
import type { Currency, IconKey } from '../data/types'
import { SYMBOL } from '../lib/format'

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
