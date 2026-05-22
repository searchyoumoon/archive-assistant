from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt, RGBColor


OUT_DIR = Path("test-files/word")


DOCUMENTS = [
    {
        "filename": "项目A_需求说明书_初版.docx",
        "title": "项目A需求说明书",
        "subtitle": "初版测试文件",
        "meta": [
            ("项目", "项目A"),
            ("流程阶段", "设计阶段"),
            ("文件内容", "需求说明"),
            ("版本", "v001"),
        ],
        "sections": [
            ("一、背景说明", [
                "本文件用于描述项目A在设计阶段的核心业务需求和交付边界。",
                "当前版本为初版，主要用于归档助手测试文件命名、目录生成和台账记录能力。",
            ]),
            ("二、核心需求", [
                "支持用户按照项目、流程阶段和文件内容分类进行资料归档。",
                "支持归档时填写修改目的、修改内容和归档人。",
                "支持归档后生成可追溯的变更台账。",
            ]),
            ("三、待确认事项", [
                "归档目录结构是否需要按年份和月份拆分。",
                "文件内容分类是否由部门统一维护。",
            ]),
        ],
    },
    {
        "filename": "项目A_需求说明书_补充审批流程.docx",
        "title": "项目A需求说明书",
        "subtitle": "补充审批流程测试文件",
        "meta": [
            ("项目", "项目A"),
            ("流程阶段", "评审阶段"),
            ("文件内容", "需求说明"),
            ("版本", "v002"),
        ],
        "sections": [
            ("一、变更目的", [
                "根据评审意见补充文件归档前的审批流程说明。",
                "本版本用于测试同一文件内容下的版本递增和修改目的归档字段。",
            ]),
            ("二、新增内容", [
                "归档前需由项目负责人确认文件内容完整性。",
                "涉及外部交付的文件需完成部门负责人复核。",
                "审批完成后方可进入正式归档目录。",
            ]),
            ("三、影响范围", [
                "该变更影响项目资料归档流程，不影响原始文件编辑流程。",
            ]),
        ],
    },
    {
        "filename": "项目A_设计图纸_设备布置调整说明.docx",
        "title": "设备布置调整说明",
        "subtitle": "CAD配套说明测试文件",
        "meta": [
            ("项目", "项目A"),
            ("流程阶段", "设计阶段"),
            ("文件内容", "设计图纸"),
            ("版本", "v003"),
        ],
        "sections": [
            ("一、修改目的", [
                "根据现场评审意见调整设备布置位置，保证检修通道和安全距离满足要求。",
            ]),
            ("二、修改内容", [
                "将1号设备向东侧移动约1.2米。",
                "调整2号设备与管线支架之间的净距。",
                "同步更新图纸说明中的设备编号和布置备注。",
            ]),
            ("三、归档建议", [
                "该文件可与对应CAD图纸一并归档，用于测试多类型文件归档场景。",
            ]),
        ],
    },
    {
        "filename": "项目B_测试记录_回归测试说明.docx",
        "title": "项目B回归测试说明",
        "subtitle": "测试记录归档样例",
        "meta": [
            ("项目", "项目B"),
            ("流程阶段", "发布阶段"),
            ("文件内容", "测试记录"),
            ("版本", "v001"),
        ],
        "sections": [
            ("一、测试范围", [
                "本次回归测试覆盖登录、权限校验、文件归档和台账查询功能。",
            ]),
            ("二、测试结论", [
                "核心流程验证通过。",
                "文件归档路径生成逻辑符合当前模板规则。",
                "台账记录字段完整，支持后续查询和导出。",
            ]),
            ("三、遗留问题", [
                "暂未验证Windows 7云桌面环境下的安装包兼容性。",
                "暂未接入Word和Excel差异比较能力。",
            ]),
        ],
    },
    {
        "filename": "内部流程优化_归档阶段_资料移交清单.docx",
        "title": "资料移交清单",
        "subtitle": "归档阶段交付资料样例",
        "meta": [
            ("项目", "内部流程优化"),
            ("流程阶段", "归档阶段"),
            ("文件内容", "交付资料"),
            ("版本", "v001"),
        ],
        "sections": [
            ("一、移交范围", [
                "项目需求说明书、设计图纸、测试记录、评审意见和最终交付资料。",
            ]),
            ("二、移交要求", [
                "所有文件需按照统一命名规则进行归档。",
                "每次变更需记录修改目的、修改内容、归档人和归档时间。",
                "历史版本不得覆盖，应保留完整追溯链路。",
            ]),
            ("三、检查项", [
                "归档目录是否正确。",
                "文件名是否符合模板。",
                "变更台账是否已生成。",
            ]),
        ],
    },
]


def set_default_styles(document: Document) -> None:
    styles = document.styles
    normal = styles["Normal"]
    normal.font.name = "Microsoft YaHei"
    normal.font.size = Pt(10.5)

    for style_name, size, color in [
        ("Title", 20, RGBColor(23, 50, 77)),
        ("Subtitle", 11, RGBColor(98, 112, 138)),
        ("Heading 1", 14, RGBColor(23, 50, 77)),
    ]:
        style = styles[style_name]
        style.font.name = "Microsoft YaHei"
        style.font.size = Pt(size)
        style.font.color.rgb = color


def add_metadata_table(document: Document, meta: list[tuple[str, str]]) -> None:
    table = document.add_table(rows=1, cols=2)
    table.style = "Table Grid"
    table.autofit = True
    header = table.rows[0].cells
    header[0].text = "字段"
    header[1].text = "内容"

    for key, value in meta:
        cells = table.add_row().cells
        cells[0].text = key
        cells[1].text = value


def create_doc(spec: dict) -> None:
    document = Document()
    set_default_styles(document)

    title = document.add_paragraph(style="Title")
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title.add_run(spec["title"])

    subtitle = document.add_paragraph(style="Subtitle")
    subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
    subtitle.add_run(spec["subtitle"])

    document.add_paragraph()
    add_metadata_table(document, spec["meta"])
    document.add_paragraph()

    for heading, paragraphs in spec["sections"]:
        document.add_heading(heading, level=1)
        for text in paragraphs:
            document.add_paragraph(text, style="Normal")

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    document.save(OUT_DIR / spec["filename"])


def main() -> None:
    for spec in DOCUMENTS:
        create_doc(spec)


if __name__ == "__main__":
    main()
