import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString } from 'class-validator';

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
    description: "Barber's public contact email address",
  })
  @IsEmail()
  readonly email!: string;

  @ApiProperty({
    example: '+44 7907882325',
    description: "Barber's phone number",
  })
  @IsString()
  readonly phone!: string;
}
