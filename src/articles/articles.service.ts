import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { ArticleStatus } from '@prisma/client';
import type { Prisma } from '@prisma/client';
import { lastValueFrom } from 'rxjs';
import { MODERATION_BUS } from '../messaging/messaging.module';
import { PrismaService } from '../prisma/prisma.service';
import { CreateArticleDto } from './dto/create-article.dto';
import {
  ARTICLE_SUBMITTED,
  ArticleSubmittedEvent,
} from './events/article-submitted.event';

@Injectable()
export class ArticlesService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(MODERATION_BUS) private readonly moderationBus: ClientProxy,
  ) {}

  async create(dto: CreateArticleDto, sellerId: string) {
    const article = await this.prisma.article.create({
      data: { ...dto, sellerId, status: ArticleStatus.DRAFT },
    });

    const event: ArticleSubmittedEvent = {
      articleId: article.id,
      sellerId,
      title: dto.title,
      description: dto.description,
      price: dto.price,
      shippingCost: dto.shippingCost,
      category: dto.category,
    };
    await lastValueFrom(this.moderationBus.emit(ARTICLE_SUBMITTED, event));

    return article;
  }

  async findOne(id: string) {
    const article = await this.prisma.article.findUnique({ where: { id } });
    if (!article) {
      throw new NotFoundException(`Article ${id} introuvable`);
    }
    return article;
  }

  // Transition seulement depuis DRAFT/PENDING : un résultat redélivré reste sans effet.
  async applyModerationResult(
    articleId: string,
    status: Extract<ArticleStatus, 'PUBLISHED' | 'REJECTED'>,
    reasons: string[],
  ): Promise<number> {
    const { count } = await this.prisma.article.updateMany({
      where: {
        id: articleId,
        status: { in: [ArticleStatus.DRAFT, ArticleStatus.PENDING] },
      },
      data: {
        status,
        rejectionReason: reasons.length > 0 ? reasons.join(', ') : null,
      },
    });
    return count;
  }

  async findPublished(limit: number, cursor?: string) {
    const cursorArticle = cursor
      ? await this.prisma.article.findUnique({
          where: { id: cursor },
          select: { id: true, createdAt: true, status: true },
        })
      : null;

    if (
      cursor &&
      (!cursorArticle || cursorArticle.status !== ArticleStatus.PUBLISHED)
    ) {
      throw new BadRequestException('Curseur de pagination invalide');
    }

    const where: Prisma.ArticleWhereInput = {
      status: ArticleStatus.PUBLISHED,
    };
    if (cursorArticle) {
      where.OR = [
        { createdAt: { lt: cursorArticle.createdAt } },
        {
          createdAt: cursorArticle.createdAt,
          id: { lt: cursorArticle.id },
        },
      ];
    }

    const articles = await this.prisma.article.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const hasMore = articles.length > limit;
    const items = articles.slice(0, limit);

    return {
      items,
      nextCursor: hasMore ? items[items.length - 1].id : null,
    };
  }
}
