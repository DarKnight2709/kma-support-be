import {
  AlignmentType,
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import * as fs from 'fs';
import * as path from 'path';
import { DataSource } from 'typeorm';

// Cấu hình kết nối database
const dataSource = new DataSource({
  type: 'postgres',
  host: '127.0.0.1',
  port: 5432,
  username: 'postgredb',
  password: 'postgredb',
  database: 'kma-training-support',
});

interface TableInfo {
  tableName: string;
  description: string;
}

interface ColumnInfo {
  columnName: string;
  dataType: string;
  udtName: string;
  isNullable: string;
  columnDefault: string | null;
  characterMaximumLength: number | null;
  numericPrecision: number | null;
  numericScale: number | null;
  isPrimaryKey: boolean;
  isForeignKey: boolean;
  isUnique: boolean;
  foreignKeyInfo: string | null;
  columnDescription: string | null;
  enumValues: string[] | null;
}

interface CustomType {
  typeName: string;
  typeType: string;
  schemaName: string;
  enumValues?: string[];
  compositeAttributes?: { name: string; type: string }[];
  description: string | null;
}

// Hàm tạo table cho danh sách ENUM types
function createEnumTypesTable(enumTypes: CustomType[]): Table {
  const rows = [
    new TableRow({
      tableHeader: true,
      children: [
        new TableCell({
          children: [
            new Paragraph({
              children: [new TextRun({ text: 'STT', bold: true })],
              alignment: AlignmentType.CENTER,
            }),
          ],
          verticalAlign: VerticalAlign.CENTER,
          width: { size: 5, type: WidthType.PERCENTAGE },
        }),
        new TableCell({
          children: [
            new Paragraph({
              children: [new TextRun({ text: 'Tên ENUM', bold: true })],
              alignment: AlignmentType.CENTER,
            }),
          ],
          verticalAlign: VerticalAlign.CENTER,
          width: { size: 30, type: WidthType.PERCENTAGE },
        }),
        new TableCell({
          children: [
            new Paragraph({
              children: [new TextRun({ text: 'Các giá trị', bold: true })],
              alignment: AlignmentType.CENTER,
            }),
          ],
          verticalAlign: VerticalAlign.CENTER,
          width: { size: 65, type: WidthType.PERCENTAGE },
        }),
      ],
    }),
  ];

  enumTypes.forEach((type, index) => {
    const enumValuesText =
      type.enumValues &&
      Array.isArray(type.enumValues) &&
      type.enumValues.length > 0
        ? type.enumValues.map((v) => `'${v}'`).join(', ')
        : 'Không có giá trị';

    rows.push(
      new TableRow({
        children: [
          new TableCell({
            children: [
              new Paragraph({
                children: [new TextRun((index + 1).toString())],
                alignment: AlignmentType.CENTER,
              }),
            ],
            verticalAlign: VerticalAlign.CENTER,
          }),
          new TableCell({
            children: [
              new Paragraph({ children: [new TextRun(type.typeName)] }),
            ],
            verticalAlign: VerticalAlign.CENTER,
          }),
          new TableCell({
            children: [
              new Paragraph({ children: [new TextRun(enumValuesText)] }),
            ],
            verticalAlign: VerticalAlign.CENTER,
          }),
        ],
      }),
    );
  });

  return new Table({
    rows,
    width: { size: 100, type: WidthType.PERCENTAGE },
  });
}

// Hàm tạo table header cho danh sách các bảng
function createTablesListTable(tables: TableInfo[]): Table {
  const rows = [
    new TableRow({
      tableHeader: true,
      children: [
        new TableCell({
          children: [
            new Paragraph({
              children: [new TextRun({ text: 'STT', bold: true })],
              alignment: AlignmentType.CENTER,
            }),
          ],
          verticalAlign: VerticalAlign.CENTER,
          width: { size: 10, type: WidthType.PERCENTAGE },
        }),
        new TableCell({
          children: [
            new Paragraph({
              children: [new TextRun({ text: 'Tên bảng', bold: true })],
              alignment: AlignmentType.CENTER,
            }),
          ],
          verticalAlign: VerticalAlign.CENTER,
          width: { size: 40, type: WidthType.PERCENTAGE },
        }),
        new TableCell({
          children: [
            new Paragraph({
              children: [new TextRun({ text: 'Mô tả', bold: true })],
              alignment: AlignmentType.CENTER,
            }),
          ],
          verticalAlign: VerticalAlign.CENTER,
          width: { size: 50, type: WidthType.PERCENTAGE },
        }),
      ],
    }),
  ];

  tables.forEach((table, index) => {
    rows.push(
      new TableRow({
        children: [
          new TableCell({
            children: [
              new Paragraph({
                children: [new TextRun((index + 1).toString())],
                alignment: AlignmentType.CENTER,
              }),
            ],
            verticalAlign: VerticalAlign.CENTER,
          }),
          new TableCell({
            children: [
              new Paragraph({ children: [new TextRun(table.tableName)] }),
            ],
            verticalAlign: VerticalAlign.CENTER,
          }),
          new TableCell({
            children: [
              new Paragraph({
                children: [new TextRun(table.description || '')],
              }),
            ],
            verticalAlign: VerticalAlign.CENTER,
          }),
        ],
      }),
    );
  });

  return new Table({
    rows,
    width: { size: 100, type: WidthType.PERCENTAGE },
  });
}

// Hàm tạo table cho chi tiết một bảng
function createTableDetailTable(
  tableName: string,
  columns: ColumnInfo[],
): Table {
  const rows = [
    new TableRow({
      tableHeader: true,
      children: [
        new TableCell({
          children: [
            new Paragraph({
              children: [new TextRun({ text: 'STT', bold: true })],
              alignment: AlignmentType.CENTER,
            }),
          ],
          verticalAlign: VerticalAlign.CENTER,
          width: { size: 5, type: WidthType.PERCENTAGE },
        }),
        new TableCell({
          children: [
            new Paragraph({
              children: [new TextRun({ text: 'Tên cột', bold: true })],
              alignment: AlignmentType.CENTER,
            }),
          ],
          verticalAlign: VerticalAlign.CENTER,
          width: { size: 20, type: WidthType.PERCENTAGE },
        }),
        new TableCell({
          children: [
            new Paragraph({
              children: [new TextRun({ text: 'Kiểu dữ liệu', bold: true })],
              alignment: AlignmentType.CENTER,
            }),
          ],
          verticalAlign: VerticalAlign.CENTER,
          width: { size: 15, type: WidthType.PERCENTAGE },
        }),
        new TableCell({
          children: [
            new Paragraph({
              children: [new TextRun({ text: 'Khóa', bold: true })],
              alignment: AlignmentType.CENTER,
            }),
          ],
          verticalAlign: VerticalAlign.CENTER,
          width: { size: 20, type: WidthType.PERCENTAGE },
        }),
        new TableCell({
          children: [
            new Paragraph({
              children: [new TextRun({ text: 'Mô tả', bold: true })],
              alignment: AlignmentType.CENTER,
            }),
          ],
          verticalAlign: VerticalAlign.CENTER,
          width: { size: 40, type: WidthType.PERCENTAGE },
        }),
      ],
    }),
  ];

  columns.forEach((column, index) => {
    let dataTypeDisplay = column.dataType;

    if (column.dataType === 'USER-DEFINED') {
      dataTypeDisplay = column.udtName;
      if (
        column.enumValues &&
        Array.isArray(column.enumValues) &&
        column.enumValues.length > 0
      ) {
        dataTypeDisplay += ' (ENUM)';
      } else {
        dataTypeDisplay += ' (User-defined)';
      }
    } else if (column.dataType === 'ARRAY') {
      dataTypeDisplay = column.udtName + '[]';
    } else {
      if (column.characterMaximumLength) {
        dataTypeDisplay += `(${column.characterMaximumLength})`;
      } else if (column.numericPrecision && column.numericScale !== null) {
        dataTypeDisplay += `(${column.numericPrecision},${column.numericScale})`;
      } else if (column.numericPrecision) {
        dataTypeDisplay += `(${column.numericPrecision})`;
      }
    }

    const keys: string[] = [];
    if (column.isPrimaryKey) keys.push('PK (Khóa chính)');
    if (column.isForeignKey) {
      keys.push(
        `FK (Khóa ngoại)${column.foreignKeyInfo ? ': ' + column.foreignKeyInfo : ''}`,
      );
    }
    if (column.isUnique && !column.isPrimaryKey) keys.push('UNIQUE (Duy nhất)');

    const descriptionParts: string[] = [];
    if (column.columnDescription) {
      descriptionParts.push(column.columnDescription);
    }
    if (column.isNullable === 'NO') {
      descriptionParts.push('Không được null');
    } else {
      descriptionParts.push('Có thể null');
    }
    if (column.columnDefault) {
      descriptionParts.push(`Giá trị mặc định: ${column.columnDefault}`);
    }
    if (
      column.enumValues &&
      Array.isArray(column.enumValues) &&
      column.enumValues.length > 0
    ) {
      descriptionParts.push(
        `Giá trị ENUM: ${column.enumValues.map((v) => `'${v}'`).join(', ')}`,
      );
    }
    const descriptionDisplay = descriptionParts.join('. ');

    rows.push(
      new TableRow({
        children: [
          new TableCell({
            children: [
              new Paragraph({
                children: [new TextRun((index + 1).toString())],
                alignment: AlignmentType.CENTER,
              }),
            ],
            verticalAlign: VerticalAlign.CENTER,
          }),
          new TableCell({
            children: [
              new Paragraph({ children: [new TextRun(column.columnName)] }),
            ],
            verticalAlign: VerticalAlign.CENTER,
          }),
          new TableCell({
            children: [
              new Paragraph({ children: [new TextRun(dataTypeDisplay)] }),
            ],
            verticalAlign: VerticalAlign.CENTER,
          }),
          new TableCell({
            children:
              keys.length > 0
                ? keys.map(
                    (key) => new Paragraph({ children: [new TextRun(key)] }),
                  )
                : [new Paragraph({ children: [new TextRun('-')] })],
            verticalAlign: VerticalAlign.CENTER,
          }),
          new TableCell({
            children: [
              new Paragraph({ children: [new TextRun(descriptionDisplay)] }),
            ],
            verticalAlign: VerticalAlign.CENTER,
          }),
        ],
      }),
    );
  });

  return new Table({
    rows,
    width: { size: 100, type: WidthType.PERCENTAGE },
  });
}

async function exportDatabaseSchema() {
  try {
    console.log('Đang kết nối tới database...');
    await dataSource.initialize();
    console.log('Kết nối thành công!');

    // Lấy danh sách các kiểu ENUM
    const enumTypesQuery = `
  SELECT 
    t.typname as type_name,
    n.nspname as schema_name,
    obj_description(t.oid, 'pg_type') as type_description,
    array_agg(e.enumlabel ORDER BY e.enumsortorder) as enum_values
  FROM pg_type t
  JOIN pg_namespace n ON t.typnamespace = n.oid
  JOIN pg_enum e ON t.oid = e.enumtypid
  WHERE t.typtype = 'e'
    AND n.nspname NOT IN ('pg_catalog', 'information_schema')
  GROUP BY t.typname, n.nspname, t.oid
  ORDER BY n.nspname, t.typname;
`;

    const enumTypesResult = await dataSource.query(enumTypesQuery);
    const customTypes: CustomType[] = enumTypesResult.map((row: any) => ({
      typeName: row.type_name,
      schemaName: row.schema_name,
      typeType: 'enum',
      enumValues: row.enum_values.replace(/[{}]/g, '').split(',') || [],
      description: row.type_description || '',
    }));

    console.log(`Tìm thấy ${customTypes.length} kiểu ENUM.`);

    // Log chi tiết các ENUM types
    if (customTypes.length > 0) {
      console.log('\nChi tiết các kiểu ENUM:');
      customTypes.forEach((type, index) => {
        console.log(`  ${index + 1}. ${type.schemaName}.${type.typeName}`);
        if (type.description) {
          console.log(`     Mô tả: ${type.description}`);
        }
        if (
          type.enumValues &&
          Array.isArray(type.enumValues) &&
          type.enumValues.length > 0
        ) {
          console.log(
            `     Giá trị: ${type.enumValues.map((v) => `'${v}'`).join(', ')}`,
          );
        } else {
          console.log(`     ⚠️ Không có giá trị`);
        }
      });
      console.log('');
    }

    // Lấy danh sách tất cả các bảng
    const tablesQuery = `
      SELECT 
        table_name,
        obj_description((quote_ident(table_schema) || '.' || quote_ident(table_name))::regclass, 'pg_class') as table_description
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_type = 'BASE TABLE'
      ORDER BY table_name;
    `;

    const tablesResult = await dataSource.query(tablesQuery);

    const tables: TableInfo[] = tablesResult.map((row: any) => ({
      tableName: row.table_name,
      description: row.table_description || '',
    }));

    console.log(`Tìm thấy ${tables.length} bảng trong database.`);

    const documentChildren: any[] = [];

    documentChildren.push(
      new Paragraph({
        children: [
          new TextRun({
            text: 'BÁO CÁO CẤU TRÚC CƠ SỞ DỮ LIỆU',
            bold: true,
            size: 32,
          }),
        ],
        alignment: AlignmentType.CENTER,
        spacing: { after: 400 },
      }),
    );

    documentChildren.push(
      new Paragraph({
        children: [
          new TextRun({
            text: 'Database: kma-training-support',
            size: 24,
          }),
        ],
        alignment: AlignmentType.CENTER,
        spacing: { after: 400 },
      }),
    );

    if (customTypes.length > 0) {
      documentChildren.push(
        new Paragraph({
          children: [
            new TextRun({
              text: '1. CÁC KIỂU DỮ LIỆU ENUM',
              bold: true,
              size: 28,
            }),
          ],
          spacing: { before: 400, after: 200 },
        }),
      );

      documentChildren.push(createEnumTypesTable(customTypes));

      documentChildren.push(
        new Paragraph({
          text: '',
          spacing: { after: 400 },
        }),
      );
    }

    documentChildren.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `${customTypes.length > 0 ? '2' : '1'}. DANH SÁCH CÁC BẢNG`,
            bold: true,
            size: 28,
          }),
        ],
        spacing: { before: 400, after: 200 },
      }),
    );

    documentChildren.push(createTablesListTable(tables));

    documentChildren.push(
      new Paragraph({
        text: '',
        spacing: { after: 400 },
      }),
    );

    documentChildren.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `${customTypes.length > 0 ? '3' : '2'}. CHI TIẾT CÁC BẢNG`,
            bold: true,
            size: 28,
          }),
        ],
        spacing: { before: 400, after: 200 },
      }),
    );

    for (let i = 0; i < tables.length; i++) {
      const table = tables[i];
      console.log(
        `Đang xử lý bảng ${i + 1}/${tables.length}: ${table.tableName}`,
      );

      const columnsQuery = `
        SELECT 
          c.column_name,
          c.data_type,
          c.udt_name,
          c.is_nullable,
          c.column_default,
          c.character_maximum_length,
          c.numeric_precision,
          c.numeric_scale,
          col_description((quote_ident(c.table_schema) || '.' || quote_ident(c.table_name))::regclass, c.ordinal_position) as column_description,
          CASE WHEN pk.column_name IS NOT NULL THEN true ELSE false END as is_primary_key,
          CASE WHEN fk.column_name IS NOT NULL THEN true ELSE false END as is_foreign_key,
          CASE WHEN uq.column_name IS NOT NULL THEN true ELSE false END as is_unique,
          fk.foreign_table_name || '.' || fk.foreign_column_name as foreign_key_info,
          CASE 
            WHEN c.data_type = 'USER-DEFINED' THEN
              (SELECT array_agg(e.enumlabel ORDER BY e.enumsortorder)
               FROM pg_type t
               JOIN pg_enum e ON t.oid = e.enumtypid
               WHERE t.typname = c.udt_name)
            ELSE NULL
          END as enum_values
        FROM information_schema.columns c
        LEFT JOIN (
          SELECT ku.table_schema, ku.table_name, ku.column_name
          FROM information_schema.table_constraints tc
          JOIN information_schema.key_column_usage ku
            ON tc.constraint_name = ku.constraint_name
            AND tc.table_schema = ku.table_schema
          WHERE tc.constraint_type = 'PRIMARY KEY'
        ) pk ON c.table_schema = pk.table_schema 
          AND c.table_name = pk.table_name 
          AND c.column_name = pk.column_name
        LEFT JOIN (
          SELECT 
            ku.table_schema,
            ku.table_name,
            ku.column_name,
            ccu.table_name as foreign_table_name,
            ccu.column_name as foreign_column_name
          FROM information_schema.table_constraints tc
          JOIN information_schema.key_column_usage ku
            ON tc.constraint_name = ku.constraint_name
            AND tc.table_schema = ku.table_schema
          JOIN information_schema.constraint_column_usage ccu
            ON tc.constraint_name = ccu.constraint_name
            AND tc.table_schema = ccu.table_schema
          WHERE tc.constraint_type = 'FOREIGN KEY'
        ) fk ON c.table_schema = fk.table_schema 
          AND c.table_name = fk.table_name 
          AND c.column_name = fk.column_name
        LEFT JOIN (
          SELECT ku.table_schema, ku.table_name, ku.column_name
          FROM information_schema.table_constraints tc
          JOIN information_schema.key_column_usage ku
            ON tc.constraint_name = ku.constraint_name
            AND tc.table_schema = ku.table_schema
          WHERE tc.constraint_type = 'UNIQUE'
        ) uq ON c.table_schema = uq.table_schema 
          AND c.table_name = uq.table_name 
          AND c.column_name = uq.column_name
        WHERE c.table_schema = 'public'
          AND c.table_name = $1
        ORDER BY c.ordinal_position;
      `;

      const columnsResult = await dataSource.query(columnsQuery, [
        table.tableName,
      ]);

      const columns: ColumnInfo[] = columnsResult.map((row: any) => ({
        columnName: row.column_name,
        dataType: row.data_type,
        udtName: row.udt_name,
        isNullable: row.is_nullable,
        columnDefault: row.column_default,
        characterMaximumLength: row.character_maximum_length,
        numericPrecision: row.numeric_precision,
        numericScale: row.numeric_scale,
        isPrimaryKey: row.is_primary_key,
        isForeignKey: row.is_foreign_key,
        isUnique: row.is_unique,
        foreignKeyInfo: row.foreign_key_info,
        columnDescription: row.column_description,
        enumValues: row.enum_values,
      }));

      const sectionNumber = customTypes.length > 0 ? '3' : '2';
      documentChildren.push(
        new Paragraph({
          children: [
            new TextRun({
              text: `${sectionNumber}.${i + 1}. Bảng: ${table.tableName}`,
              bold: true,
              size: 24,
            }),
          ],
          spacing: { before: 300, after: 100 },
        }),
      );

      if (table.description) {
        documentChildren.push(
          new Paragraph({
            children: [
              new TextRun({
                text: `Mô tả: ${table.description}`,
                italics: true,
              }),
            ],
            spacing: { after: 100 },
          }),
        );
      }

      documentChildren.push(createTableDetailTable(table.tableName, columns));

      documentChildren.push(
        new Paragraph({
          text: '',
          spacing: { after: 200 },
        }),
      );
    }

    const doc = new Document({
      sections: [
        {
          properties: {
            page: {
              margin: {
                top: 1440,
                right: 1440,
                bottom: 1440,
                left: 1440,
              },
            },
          },
          children: documentChildren,
        },
      ],
    });

    const outputPath = path.join(process.cwd(), 'database-schema-report.docx');
    const buffer = await Packer.toBuffer(doc);
    fs.writeFileSync(outputPath, buffer);

    console.log('\n✅ Xuất báo cáo thành công!');
    console.log(`📄 File đã được lưu tại: ${outputPath}`);
    console.log(`📊 Tổng số bảng: ${tables.length}`);
    console.log(`📊 Tổng số kiểu ENUM: ${customTypes.length}`);

    await dataSource.destroy();
  } catch (error) {
    console.error('❌ Lỗi khi xuất database schema:', error);
    process.exit(1);
  }
}

exportDatabaseSchema();
