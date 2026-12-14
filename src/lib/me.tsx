import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase } from './supabase'

export type Role = 'admin' | 'cook' | 'helper'

export interface Me {
  memberId: string
  householdId: string
  displayName: string
  role: Role
  color: string
}

export type MeState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; me: Me }

const MeContext = createContext<MeState | null>(null)

export function MeProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<MeState>({ status: 'loading' })

  useEffect(() => {
    let active = true

    async function loadMe(userId: string) {
      const { data, error } = await supabase
        .from('members')
        .select('id, household_id, display_name, role, color')
        .eq('user_id', userId)
        .maybeSingle()
      if (!active) return
      if (error || !data) {
        setState({ status: 'signed-out' })
        return
      }
      setState({
        status: 'signed-in',
        me: {
          memberId: data.id,
          householdId: data.household_id,
          displayName: data.display_name,
          role: data.role,
          color: data.color,
        },
      })
    }

    // onAuthStateChange fires once with the current session right after subscribing,
    // so this covers both the first load and later sign-in/sign-out. Supabase warns
    // against awaiting anything inside the callback itself (it can deadlock the auth
    // client), so the actual query is deferred to the next tick.
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return
      if (session?.user) {
        const userId = session.user.id
        setTimeout(() => {
          if (active) void loadMe(userId)
        }, 0)
      } else {
        setState({ status: 'signed-out' })
      }
    })

    return () => {
      active = false
      subscription.subscription.unsubscribe()
    }
  }, [])

  return <MeContext.Provider value={state}>{children}</MeContext.Provider>
}

export function useMe(): MeState {
  const ctx = useContext(MeContext)
  if (!ctx) {
    throw new Error('useMe must be used inside MeProvider')
  }
  return ctx
}
