"""AI reading of careers pages: which links are open positions, and which link is the careers page.

The model only ever answers with numbers from a numbered link list, so it cannot invent URLs.
"""

from __future__ import annotations

from openai import OpenAI
from pydantic import BaseModel, Field

from crawler.careers.browser import PageLink
from crawler.careers.links import format_links
from crawler.config import settings

MAX_PAGE_CHARS = 15_000


class CareerJob(BaseModel):
    title: str = Field(description="Job title as written on the page.")
    link: int | None = Field(
        description="Number of the link that opens this job's own page, from the numbered link list; "
        "null if the job is described only on this page."
    )
    location: str | None = Field(description="Location as written on the page, if shown.")


class CareersListing(BaseModel):
    is_careers_page: bool = Field(
        description="True if this is where the company lists its open positions, even if none are open right now."
    )
    jobs: list[CareerJob] = Field(
        description="Open positions on this page located in Serbia, remote positions open to Serbia, and positions "
        "without a shown location; skip positions in other countries. Exclude open/spontaneous applications, news, "
        "blog posts and events. At most 60."
    )
    more_jobs_link: int | None = Field(
        description="When this page does not list the positions itself: number of the link that leads to the list "
        "(an 'Open positions' button, or the company's board on Greenhouse, Lever, Workable, Teamtailor...). "
        "Otherwise null."
    )


class CareersLinkChoice(BaseModel):
    link: int | None = Field(description="Number of the link to the company's careers or open positions page, or null.")


LISTING_PROMPT = """You read a company's careers page for a Serbian IT job platform.
The input has the page text and a numbered list of the page's links.
- List every open position on the page, with the number of the link that opens it. Use only numbers from the list.
- If the page is a landing page that links to the real list of positions, return that link as more_jobs_link.
- Do not invent positions. Menus, cookie banners, footers, testimonials and benefits are not positions."""

PICK_PROMPT = """From the numbered links of a company's homepage, pick the link to the company's careers or
open positions page (e.g. "Careers", "Karijera", "Jobs", "Join us", a Greenhouse/Lever/Workable board).
Return null if no link leads there."""


class CareersAI:
    def __init__(self, client: OpenAI | None = None, model: str | None = None) -> None:
        if client is None and not settings.openai_api_key:
            raise RuntimeError("OPENAI_API_KEY is not set (see crawler/.env)")
        self.client = client or OpenAI(api_key=settings.openai_api_key)
        self.model = model or settings.model_fast

    def read_listing(self, company: str, url: str, text: str, links: list[PageLink]) -> CareersListing:
        page = f"Company: {company}\nURL: {url}\n\nPage text:\n{text[:MAX_PAGE_CHARS]}\n\nLinks:\n{format_links(links)}"
        response = self.client.responses.parse(
            model=self.model, instructions=LISTING_PROMPT, input=page, text_format=CareersListing
        )
        if response.output_parsed is None:
            raise RuntimeError("The model returned no structured output")
        return response.output_parsed

    def pick_careers_link(self, company: str, links: list[PageLink]) -> int | None:
        response = self.client.responses.parse(
            model=self.model,
            instructions=PICK_PROMPT,
            input=f"Company: {company}\n\nLinks:\n{format_links(links)}",
            text_format=CareersLinkChoice,
        )
        choice = response.output_parsed
        return choice.link if choice is not None else None
