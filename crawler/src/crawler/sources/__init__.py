from crawler.sources.helloworld import HelloWorldSource
from crawler.sources.infostud import InfostudSource
from crawler.sources.joberty import JobertySource
from crawler.sources.jooble import JoobleSource

SOURCES = {
    "helloworld": HelloWorldSource,
    "infostud": InfostudSource,
    "joberty": JobertySource,
    "jooble": JoobleSource,
}

__all__ = ["SOURCES", "HelloWorldSource", "InfostudSource", "JobertySource", "JoobleSource"]
