import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString } from 'class-validator';

export class CreateBarberDto {
  @ApiProperty({
    example: 'dfsdfmk',
    description: 'Barber ID',
  })
  @IsString()
  readonly barberId!: string;

  @ApiProperty({
    example: 'Eric',
    description: "Barber's Name",
  })
  @IsString()
  readonly name!: string;

  @ApiProperty({
    example: 'eric@example.com',
    type: String,
    format: 'email',
    required: false,
    nullable: true,
    description:
      "Barber's public contact email address. Defaults to the linked account's sign-up email when omitted or null.",
  })
  @IsOptional()
  @IsEmail()
  readonly email?: string | null;

  @ApiProperty({
    example: '+44 7907882325',
    description: "Barber's phone number",
  })
  @IsString()
  readonly phone!: string;
}
