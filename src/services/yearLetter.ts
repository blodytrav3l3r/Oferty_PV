import prisma from '../prismaClient';

const YEAR_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function nextYearLetter(previousValue: string | null | undefined): string {
    const previousLetter = previousValue?.trim().toUpperCase() ?? '';
    if (!previousLetter) return YEAR_LETTERS[0];
    const previousIndex = YEAR_LETTERS.indexOf(previousLetter);
    if (previousIndex < 0) return YEAR_LETTERS[0];
    return YEAR_LETTERS[(previousIndex + 1) % YEAR_LETTERS.length];
}

export async function getYearLetter(year: number): Promise<string> {
    const current = await prisma.settings.findUnique({
        where: { key: `year_letter_${year}` }
    });
    const currentLetter = current?.value?.trim();
    if (currentLetter) return currentLetter.toUpperCase();

    const previous = await prisma.settings.findUnique({
        where: { key: `year_letter_${year - 1}` }
    });
    return nextYearLetter(previous?.value);
}
