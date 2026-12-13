import { BadRequestException, Body, Controller, Get, Header, Inject, Param, Post, Query } from '@nestjs/common';
import { RoutersService, type RouterBootstrapDto, type RouterTestDto } from './routers.service.ts';

@Controller('v1/routers')
export class RoutersController {
  constructor(@Inject(RoutersService) private readonly routersService: RoutersService) {}

  @Get('bootstrap.rsc')
  @Header('Content-Type', 'text/plain; charset=utf-8')
  @Header('Cache-Control', 'no-store, max-age=0')
  bootstrapRouter(@Query() query: RouterBootstrapDto): string {
    return this.routersService.createBootstrapScript(query);
  }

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
