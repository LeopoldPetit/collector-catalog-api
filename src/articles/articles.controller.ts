import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { ThrottlerGetTrackerFunction } from '@nestjs/throttler';
import { AuthenticatedUser } from '../auth/authenticated-user';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ArticlesService } from './articles.service';
import { CreateArticleDto } from './dto/create-article.dto';
import {
  DEFAULT_ARTICLES_PAGE_SIZE,
  PublishedArticlesQueryDto,
} from './dto/published-articles-query.dto';

const sellerTracker: ThrottlerGetTrackerFunction = (request) => {
  const user: unknown = request.user;
  if (
    typeof user === 'object' &&
    user !== null &&
    'sub' in user &&
    typeof user.sub === 'string'
  ) {
    return `seller:${user.sub}`;
  }

  const ip: unknown = request.ip;
  return typeof ip === 'string' && ip.length > 0 ? `ip:${ip}` : 'unknown';
};

@Controller('articles')
export class ArticlesController {
  constructor(private readonly articlesService: ArticlesService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard, ThrottlerGuard)
  @Throttle({
    default: {
      limit: 10,
      ttl: 60_000,
      getTracker: sellerTracker,
    },
  })
  @Roles('vendeur')
  create(
    @Body() dto: CreateArticleDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.articlesService.create(dto, user.sub);
  }

  @Get()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  findAll(@Query() query: PublishedArticlesQueryDto) {
    return this.articlesService.findPublished(
      query.limit ?? DEFAULT_ARTICLES_PAGE_SIZE,
      query.cursor,
    );
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.articlesService.findOne(id);
  }
}
