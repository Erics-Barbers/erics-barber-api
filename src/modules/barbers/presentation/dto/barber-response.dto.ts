import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class PublicBarberResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() displayName!: string;
  @ApiProperty() phone!: string;
  @ApiProperty({ type: String, format: 'email', nullable: true })
  publicEmail!: string | null;
}

export class BarberResponseDto extends PublicBarberResponseDto {
  @ApiProperty() userId!: string;
  @ApiProperty() isActive!: boolean;
  @ApiProperty({ format: 'date-time' }) createdAt!: Date;
  @ApiPropertyOptional({ format: 'date-time', nullable: true })
  deactivatedAt!: Date | null;
}
