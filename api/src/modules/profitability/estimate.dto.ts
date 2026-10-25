import { DecimalInput } from '../../common/dto/fields.js';
export class EstimateDto {
  @DecimalInput() rate: string;
  @DecimalInput() loadedMiles: string;
  @DecimalInput() deadheadMiles: string;
  @DecimalInput() fuelCostPerMile: string;
  @DecimalInput() driverCostPerMile: string;
  @DecimalInput() otherCostPerMile: string;
}
