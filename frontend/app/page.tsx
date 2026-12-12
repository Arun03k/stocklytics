import { redirect } from 'next/navigation'

export default function Home() {
  redirect(process.env.VERCEL === '1' ? '/demo' : '/dashboard')
}
