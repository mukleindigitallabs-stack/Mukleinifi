import { BadRequestException, Body, Controller, Inject, Param, Post } from '@nestjs/common';
import { RoutersService, type RouterTestDto } from './routers.service.ts';

@Controller('v1/routers')
export class RoutersController {
  constructor(@Inject(RoutersService) private readonly routersService: RoutersService) {}

  @Post(':id/test')
  async testConnectivity(@Param('id') id: string, @Body() body: RouterTestDto) {
    if (!body?.host || typeof body.host !== 'string') {
      throw new BadRequestException('Router host/IP is required.');
    }
    return this.routersService.testRouterConnectivity(id, body);
  }

  @Post(':id/sync')
  async syncVouchers(@Param('id') id: string, @Body() body: { voucherCodes?: string[]; host?: string; isTestSimulator?: boolean }) {
    const codes = Array.isArray(body?.voucherCodes) ? body.voucherCodes : [];
    return this.routersService.syncVouchers(id, codes, body?.host || '', body?.isTestSimulator === true);
  }
}
