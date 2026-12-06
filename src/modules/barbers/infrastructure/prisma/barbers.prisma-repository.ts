import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/infrastructure/prisma/prisma.service';
import { CreateBarberDto } from '../../presentation/dto/create-barber.dto';
import { UpdateBarberDto } from '../../presentation/dto/update-barber.dto';

@Injectable()
export class BarbersService {
  constructor(private readonly prismaService: PrismaService) {}

  async getAllBarbers() {
    return await this.prismaService.barber.findMany({
      where: { isActive: true },
      orderBy: { displayName: 'asc' },
      select: { id: true, displayName: true, phone: true, publicEmail: true },
    });
  }

  async getAllBarberProfiles() {
    return this.prismaService.barber.findMany({
      orderBy: { displayName: 'asc' },
    });
  }

  async getBarberById(barberId: string, userId?: string) {
    return await this.prismaService.barber.findUnique({
      where: { id: barberId, userId },
    });
  }

  async createBarber(dto: CreateBarberDto) {
    await this.prismaService.barber.create({
      data: {
        displayName: dto.name,
        phone: dto.phone,
        publicEmail: dto.email,
        user: { connect: { id: dto.barberId } },
      },
    });
  }

  async updateBarber(barberId: string, dto: UpdateBarberDto) {
    await this.prismaService.barber.update({
      where: { id: barberId },
      data: {
        phone: dto.phone,
        publicEmail: dto.publicEmail,
      },
    });
  }

  async deleteBarber(barberId: string) {
    await this.prismaService.barber.delete({
      where: { id: barberId },
    });
  }
}
