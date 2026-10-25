import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  MinLength,
  MaxLength,
  Equals,
  Matches,
} from 'class-validator';
import { Text, Email, Bool } from '../../common/dto/fields.js';
export class SigninDto {
  @Email(true) email: string;
  @ApiProperty({ minLength: 10, maxLength: 128 })
  @IsString()
  @MinLength(10)
  @MaxLength(128)
  password: string;
  @Bool() rememberMe?: boolean;
}
export class SignupDto {
  @Text(true, 150) @Matches(/\S/) companyName: string;
  @Text(true, 100) @Matches(/\S/) firstName: string;
  @Text(true, 100) @Matches(/\S/) lastName: string;
  @Email(true) email: string;
  @ApiProperty({ minLength: 10, maxLength: 128 })
  @IsString()
  @MinLength(10)
  @MaxLength(128)
  password: string;
  @ApiProperty({ enum: [true] }) @Equals(true) termsAccepted: boolean;
}
