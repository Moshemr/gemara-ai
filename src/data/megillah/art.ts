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
} as const

export type Illustration = keyof typeof illustrations
export function illustrated(visual: string): visual is Illustration {
  return Object.hasOwn(illustrations, visual)
}
