import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const DEFAULT_ARTICLES_PAGE_SIZE = 20;
export const MAX_ARTICLES_PAGE_SIZE = 100;

export class PublishedArticlesQueryDto {
  @IsOptional()
  @IsIn(['published'])
  status?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_ARTICLES_PAGE_SIZE)
  limit?: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(36)
  cursor?: string;
}
