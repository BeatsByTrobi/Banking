import { useState } from 'react'
import { LogOut, RotateCcw, Trash2 } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { usePrefs, type ThemePref } from '../store/Prefs'
import { useBank } from '../store/BankContext'
import { useSite } from '../store/Site'
import { money } from '../lib/format'
import { Avatar, Modal, Section, Segmented, Toggle } from '../components/ui'
import { useToast } from '../components/Toast'

export default function ProfilePage() {
  const { user, logout, lock, deleteAccount } = useAuth()
  const { prefs, setPref } = usePrefs()
  const { actions } = useBank()
  const { settings } = useSite()
  const toast = useToast()
  const [confirmReset, setConfirmReset] = useState(false)
  if (!user) return null

  return (
    <div className="page narrow">
      <section className="profile-hero">
        <Avatar name={`${user.firstName} ${user.lastName}`} size={72} />
        <h1>
          {user.firstName} {user.lastName}
        </h1>
        <p className="muted">{user.handle}</p>
        <p className="muted small">{user.plan} plan</p>
      </section>

      <Section title="Personal details">
        <dl className="detail-list">
          <div>
            <dt>Email</dt>
            <dd>{user.email}</dd>
          </div>
          <div>
            <dt>Name</dt>
            <dd>
              {user.firstName} {user.lastName}
            </dd>
          </div>
          <div>
            <dt>Daily Uitkering</dt>
            <dd>{money(settings.uitkering)}</dd>
          </div>
        </dl>
      </Section>

      <Section title="Appearance">
        <div className="setting-row">
          <span>
            <strong>Theme</strong>
            <small>Dark is the default</small>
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

      <Section title="Security">
        <div className="setting-row">
          <span>
            <strong>Auto-lock</strong>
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
            <strong>Biometric login</strong>
            <small>Simulated, Larp Bank always asks for the passcode</small>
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

      <Section title="Notifications">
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

      <Section title="About Groat">
        <p className="muted">
          Groat is a Larp Bank: a banking app for live-action roleplay. Its money only exists in the game and can’t be bought, deposited or cashed out. Stock prices are real, the money is not.
        </p>
        <div className="row-actions start">
          <button type="button" className="btn ghost" onClick={() => setConfirmReset(true)}>
            {user.isDemo ? (
              <>
                <RotateCcw size={16} /> Reset demo data
              </>
            ) : (
              <>
                <Trash2 size={16} /> Delete account
              </>
            )}
          </button>
          <button type="button" className="btn danger" onClick={() => logout()}>
            <LogOut size={16} /> Log out
          </button>
        </div>
      </Section>

      <Modal open={confirmReset} onClose={() => setConfirmReset(false)} title={user.isDemo ? 'Reset demo data?' : 'Delete your account?'}>
        <p className="muted">
          {user.isDemo
            ? 'Balances, transactions, cards and contacts go back to their original demo state'
            : 'Your balance, investments and history are removed from this browser. This can’t be undone.'}
        </p>
        <div className="row-actions">
          <button type="button" className="btn ghost" onClick={() => setConfirmReset(false)}>
            Cancel
          </button>
          <button
            type="button"
            className={`btn ${user.isDemo ? 'primary' : 'danger'}`}
            onClick={() => {
              setConfirmReset(false)
              if (!user.isDemo) return void deleteAccount()
              actions.reset()
              toast('Demo data reset')
            }}
          >
            {user.isDemo ? 'Reset' : 'Delete account'}
          </button>
        </div>
      </Modal>
    </div>
  )
}
