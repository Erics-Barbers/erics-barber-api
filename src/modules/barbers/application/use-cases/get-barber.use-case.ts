import { Injectable, NotFoundException } from '@nestjs/common';
import { Role } from 'src/common/constants/role.enum';

import { BarbersService } from '../../infrastructure/prisma/barbers.prisma-repository';

@Injectable()
export class GetBarberUseCase {
  constructor(private readonly barbersService: BarbersService) {}

  async execute(barberId: string, userId: string, role: Role) {
    const barber = await this.barbersService.getBarberById(
      barberId,
      role === Role.Admin ? undefined : userId,
    );
    if (!barber) {
      throw new NotFoundException('Barber not found');
    }
    return barber;
  }
}
