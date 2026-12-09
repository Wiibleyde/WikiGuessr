import type {
    ArticlePart,
    HintMap,
    MaskedArticle,
    RevealedMap,
    Token,
} from "@wikiguessr/shared/game";
import { posKey } from "@wikiguessr/shared/positions";
import { memo, type ReactNode } from "react";
import { Slot } from "./Slot";

interface TokenListProps {
    tokens: Token[];
    section: number;
    part: ArticlePart;
    revealed: RevealedMap;
    hints: HintMap;
    lastFoundKeys: ReadonlySet<string>;
    selectedKeys: ReadonlySet<string>;
}

function TokenList({
    tokens,
    section,
    part,
    revealed,
    hints,
    lastFoundKeys,
    selectedKeys,
}: TokenListProps): ReactNode {
    return tokens.map((token) => {
        if (token.type === "punct") {
            if (token.text === "\n") return <br key={token.id} />;
            return (
                <span key={token.id} className="text-muted">
                    {token.text}
                </span>
            );
        }
        const key = posKey(section, part, token.index);
        return (
            <Slot
                key={token.id}
                slotKey={key}
                length={token.length}
                text={revealed[key]}
                hint={hints[key]}
                isLastFound={lastFoundKeys.has(key)}
                isSelected={selectedKeys.has(key)}
            />
        );
    });
}

interface ArticleViewProps {
    article: MaskedArticle;
    revealed: RevealedMap;
    hints: HintMap;
    lastFoundKeys: ReadonlySet<string>;
    selectedKeys: ReadonlySet<string>;
}

const CARD = "rounded-xl border border-border bg-surface p-4 shadow-sm sm:p-5";

// Memoized: typing in the guess input must not re-render thousands of word slots.
export const ArticleView = memo(function ArticleView({
    article,
    revealed,
    hints,
    lastFoundKeys,
    selectedKeys,
}: ArticleViewProps): ReactNode {
    const shared = { revealed, hints, lastFoundKeys, selectedKeys };
    return (
        <article
            aria-label="Article à deviner"
            className="min-w-0 flex-1 space-y-4"
        >
            <div className={CARD}>
                <h2 className="break-words font-bold font-heading text-2xl leading-[2.2]">
                    <TokenList
                        tokens={article.sections[0]?.titleTokens ?? []}
                        section={0}
                        part="title"
                        {...shared}
                    />
                </h2>
            </div>
            {article.sections.map((section, index) => (
                <section
                    key={section.contentTokens[0]?.id ?? `section-${index}`}
                    className={CARD}
                >
                    {index > 0 && section.titleTokens.length > 0 && (
                        <h3 className="mb-2 break-words font-heading font-semibold text-lg text-text leading-[2.2]">
                            <TokenList
                                tokens={section.titleTokens}
                                section={index}
                                part="title"
                                {...shared}
                            />
                        </h3>
                    )}
                    <div className="break-words text-sm leading-[2.2] sm:text-[0.95rem]">
                        <TokenList
                            tokens={section.contentTokens}
                            section={index}
                            part="content"
                            {...shared}
                        />
                    </div>
                </section>
            ))}
        </article>
    );
});
