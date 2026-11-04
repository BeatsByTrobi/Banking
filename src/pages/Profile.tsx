import { useState } from 'react'
import { LogOut, RotateCcw, ShieldCheck, Bell, Lock, Fingerprint, Info, Crown } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { usePrefs, type ThemePref } from '../store/Prefs'
import { useBank } from '../store/BankContext'
import { Avatar, Modal, Section, Segmented, Toggle } from '../components/ui'
import { useToast } from '../components/Toast'

export default function ProfilePage() {
  const { user, logout, lock } = useAuth()
  const { prefs, setPref } = usePrefs()
  const { actions } = useBank()
  const toast = useToast()
  const [confirmReset, setConfirmReset] = useState(false)
  if (!user) return null

  return (
    <div className="page narrow">
      <section className="profile-hero">
        <Avatar name={`${user.firstName} ${user.lastName}`} color="linear-gradient(135deg,#7b61ff,#19c2c9)" size={88} />
        <h1>
          {user.firstName} {user.lastName}
        </h1>
        <p className="muted">{user.handle}</p>
        <span className="plan-pill">
          <Crown size={14} /> {user.plan}
        </span>
      </section>

      <Section title="Personal details">
        <dl className="detail-list">
          <div>
            <dt>Email</dt>
            <dd>{user.email}</dd>
          </div>
          <div>
            <dt>Phone</dt>
            <dd>{user.phone}</dd>
          </div>
          <div>
            <dt>Address</dt>
            <dd>1 Example Street, Demo City</dd>
          </div>
        </dl>
      </Section>

      <Section title="Appearance">
        <div className="setting-row">
          <span>
            <strong>Theme</strong>
            <small>Dark is the default look</small>
          </span>
          <Segmented<ThemePref>
            label="Theme"
            value={prefs.theme}
            onChange={(v) => setPref('theme', v)}
            options={[
              { value: 'dark', label: 'Dark' },
              { value: 'light', label: 'Light' },
              { value: 'system', label: 'Auto' },
            ]}
          />
        </div>
        <div className="setting-row">
          <span>
            <strong>Hide balances</strong>
            <small>Mask amounts across the app</small>
          </span>
          <Toggle checked={prefs.hideBalances} label="Hide balances" onChange={(v) => setPref('hideBalances', v)} />
        </div>
      </Section>

      <Section title={<><ShieldCheck size={18} /> Security</>}>
        <div className="setting-row">
          <span>
            <strong>
              <Lock size={15} /> Auto-lock
            </strong>
            <small>Lock the app after inactivity</small>
          </span>
          <select value={prefs.autoLock} onChange={(e) => setPref('autoLock', Number(e.target.value))} aria-label="Auto-lock timeout">
            <option value={1}>1 minute</option>
            <option value={5}>5 minutes</option>
            <option value={15}>15 minutes</option>
            <option value={0}>Never</option>
          </select>
        </div>
        <div className="setting-row">
          <span>
            <strong>
              <Fingerprint size={15} /> Biometric login
            </strong>
            <small>Simulated — the demo always uses the passcode</small>
          </span>
          <Toggle checked={prefs.biometrics} label="Biometric login" onChange={(v) => setPref('biometrics', v)} />
        </div>
        <div className="setting-row">
          <span>
            <strong>Lock now</strong>
            <small>Require the passcode to continue</small>
          </span>
          <button type="button" className="btn small ghost" onClick={lock}>
            Lock
          </button>
        </div>
      </Section>

      <Section title={<><Bell size={18} /> Notifications</>}>
        <div className="setting-row">
          <span>
            <strong>Payments & security</strong>
            <small>Card payments, transfers, sign-ins</small>
          </span>
          <Toggle checked={prefs.notifyPayments} label="Payment notifications" onChange={(v) => setPref('notifyPayments', v)} />
        </div>
        <div className="setting-row">
          <span>
            <strong>Offers & news</strong>
            <small>Product updates and tips</small>
          </span>
          <Toggle checked={prefs.notifyMarketing} label="Marketing notifications" onChange={(v) => setPref('notifyMarketing', v)} />
        </div>
      </Section>

      <Section title={<><Info size={18} /> About this demo</>}>
        <p className="muted">
          Lumo is a fictional bank built to showcase banking UI/UX. Balances, cards, contacts, merchants and assets are invented. Everything is stored only in this browser — reset it whenever you like.
        </p>
        <div className="row-actions start">
          <button type="button" className="btn ghost" onClick={() => setConfirmReset(true)}>
            <RotateCcw size={16} /> Reset demo data
          </button>
          <button type="button" className="btn danger" onClick={logout}>
            <LogOut size={16} /> Log out
          </button>
        </div>
      </Section>

      <Modal open={confirmReset} onClose={() => setConfirmReset(false)} title="Reset demo data?">
        <p className="muted">All balances, transactions, cards and contacts go back to their original demo state.</p>
        <div className="row-actions">
          <button type="button" className="btn ghost" onClick={() => setConfirmReset(false)}>
            Cancel
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              actions.reset()
              setConfirmReset(false)
              toast('Demo data reset')
            }}
          >
            Reset
          </button>
        </div>
      </Modal>
    </div>
  )
}
