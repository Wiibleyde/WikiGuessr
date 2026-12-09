export interface WikiSection {
    title: string;
    content: string;
}

export interface WikiPage {
    title: string;
    url: string;
    images: string[];
    sections: WikiSection[];
}
