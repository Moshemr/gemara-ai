export const illustrations = {
  feast: 'grove',
  minyan: 'assembly',
  city: 'assembly',
  months: 'moon',
  delay: 'moon',
  offering: 'moon',
  rabbi: 'grove',
  planting: 'grove',
  custom: 'grove',
  tiberias: 'lake',
  huzal: 'lake',
  names: 'lake',
  shores: 'lake',
  cities: 'gates',
  adar: 'moon',
  gifts: 'basket',
  manuscript: 'parchment',
  sanctuary: 'gates',
  court: 'court',
  synagogue: 'assembly',
  readings: 'bimah',
  hours: 'daylight',
} as const

export type Illustration = keyof typeof illustrations
export function illustrated(visual: string): visual is Illustration {
  return Object.hasOwn(illustrations, visual)
}
