import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, ValidateIf } from 'class-validator';

export class UpdateBarberDto {
  @ApiProperty({
    example: '+44 7907882325',
    description: "Barber's phone number",
    required: false,
  })
  @IsOptional()
  @IsString()
  readonly phone?: string;

  @ApiProperty({
    type: String,
    format: 'email',
    required: false,
    description:
      'Public contact email. Omit to keep the existing address; null and empty addresses are not allowed.',
  })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsEmail()
  readonly publicEmail?: string;
}
