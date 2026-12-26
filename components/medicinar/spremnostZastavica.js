// „Spremnost za prijemni” je skrivena dok se napredak za predmete prijemnog ne zapisuje.
// Vrijednost se ugrađuje pri buildu; uključuje je samo točno "true".
export const spremnostUkljucena = () => process.env.NEXT_PUBLIC_MEDICINAR_SPREMNOST_ENABLED === 'true'
