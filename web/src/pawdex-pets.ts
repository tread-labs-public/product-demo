const portraits = { hamster: 'nibs', cat: 'miso', dog: 'wags' }
type Pet = keyof typeof portraits
const photos = new Map<Pet, HTMLImageElement>()
let loading: Promise<void> | undefined

export function preparePawdex() {
  loading ??= Promise.all([
    document.fonts.load('600 32px Geist'),
    ...Object.entries(portraits).map(async ([pet, name]) => {
      const image = new Image()
      image.src = '/pawdex/' + name + '.webp'
      await image.decode()
      photos.set(pet as Pet, image)
    }),
  ]).then(() => {}).catch(cause => {
    loading = undefined
    throw new Error('Could not load the Pawdex artwork. Check your connection and try again.', { cause })
  })
  return loading
}

export function drawPet(c: CanvasRenderingContext2D, pet: Pet, x: number, y: number, radius: number, _time: number) {
  const photo = photos.get(pet)
  if (photo && radius > 0) c.drawImage(photo, x - radius, y - radius, radius * 2, radius * 2)
}
