import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString } from 'class-validator';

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
    nullable: true,
    required: false,
  })
  @IsOptional()
  @IsEmail()
  readonly publicEmail?: string | null;
}
