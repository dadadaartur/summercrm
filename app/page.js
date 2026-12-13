import { cookies } from 'next/headers'
import SignInScreen from '../components/sign-in-screen'
import { authConfig } from '../lib/supabase/config.mjs'
import { pilotAllowed } from '../lib/pilot.mjs'

export default async function Home() {
  const config = authConfig()
  return <SignInScreen config={config} hasPilotCode={pilotAllowed(config, await cookies())} />
}
