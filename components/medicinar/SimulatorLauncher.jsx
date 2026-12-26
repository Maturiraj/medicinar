import Link from 'next/link'

// Simulator prijemnog još ne postoji, pa ga ne nudimo ni besplatno ni uz plan.
export default function SimulatorLauncher({ studij }) {
  return (
    <section style={{
      padding:'24px 26px',borderRadius:18,
      background:'linear-gradient(135deg,rgba(251,146,60,.08),rgba(248,113,113,.04))',
      border:'1px solid rgba(251,146,60,.22)',
    }}>
      <h2 style={{fontFamily:'var(--fh)',fontSize:18,fontWeight:700,letterSpacing:'-.015em',marginBottom:6}}>
        🎯 Simulator prijemnog: {studij.fak_short}
      </h2>
      <p style={{fontSize:13,color:'var(--muted)',lineHeight:1.55,marginBottom:16}}>
        Simulator još pripremamo. Dotad vježbaj na ispitima državne mature.
      </p>
      <Link href="/discere" style={{
        display:'inline-flex',alignItems:'center',minHeight:44,padding:'10px 18px',borderRadius:12,fontSize:13,fontWeight:700,
        background:'rgba(255,255,255,.06)',color:'var(--text)',border:'1px solid var(--bdr)',textDecoration:'none',
      }}>
        Vježbaj u Discereu →
      </Link>
    </section>
  )
}
