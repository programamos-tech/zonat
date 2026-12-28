/** Se intentó vender uno o más productos por menos de su costo de adquisición. */
export class BelowCostError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BelowCostError'
  }
}
