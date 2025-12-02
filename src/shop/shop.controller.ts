import { Controller, Get } from '@nestjs/common';

@Controller('shop')
export class ShopController {
  @Get('catalog')
  catalog() {
    const items = Array.from({ length: 12 }).map((_, i) => {
      const n = i + 1;
      return {
        id: `frame_${n}`,
        type: 'frame',
        name: `Aro ${n}`,
        image: `/assets/${n}.png`,
        source: 'shop',
        price: 100,
      };
    });
    return items;
  }
}