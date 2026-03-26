import { Type } from 'class-transformer';
import {
    ValidateNested,
    IsString,
    IsEmail,
    IsInt,
    Min,
    Equals,
    IsEnum,
    IsBoolean,
    IsOptional,
    Length,
    Matches,
} from 'class-validator';
import { CardBrand, Currency } from '@io/domain';

export class CustomerDto {
    @IsString()
    @Matches(/^DNI$/, { message: 'documentType must be "DNI"' })
    documentType: string;

    @IsString()
    @Length(8, 8, { message: 'documentNumber must be exactly 8 digits' })
    @Matches(/^[0-9]+$/, { message: 'documentNumber must contain only numbers' })
    documentNumber: string;

    @IsString()
    @Length(1, 100, { message: 'fullName must be between 1 and 100 characters' })
    fullName: string;

    @IsInt()
    @Min(18, { message: 'age must be at least 18' })
    age: number;

    @IsEmail()
    email: string;
}

export class ProductDto {
    @Equals(CardBrand.VISA, { message: 'type must be VISA' })
    type: CardBrand;

    @IsEnum(Currency, { message: 'currency must be PEN or USD' })
    currency: Currency;
}

export class IssueCardDto {
    @ValidateNested()
    @Type(() => CustomerDto)
    customer: CustomerDto;

    @ValidateNested()
    @Type(() => ProductDto)
    product: ProductDto;

    @IsBoolean()
    @IsOptional()
    forceError?: boolean;
}
