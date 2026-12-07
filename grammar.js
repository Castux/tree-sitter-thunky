/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

// Tree-sitter grammar for Thunky 2 (docs/LANGUAGE.md in the main repository).
// It is for highlighting and navigation, not validation: it accepts what the
// compiler accepts, and a little more where being exact would cost conflicts.
// As in the compiler, a pattern is read as an expression: a lambda's pattern
// is an application or an atom, and `p as x` may appear wherever an
// expression can (the compiler then rejects it outside a pattern).

const sep1 = (rule, separator) => seq(rule, repeat(seq(separator, rule)));

module.exports = grammar({
  name: 'thunky',

  extras: $ => [/\s+/, $.comment],

  // Keywords are extracted from identifiers, so `type` or `as` never lexes as a
  // name.
  word: $ => $.identifier,

  rules: {

    // ----------------------------------------------------------------- root
    // A program is an expression; a module is `module` and its declarations,
    // optionally after `let … in` and its private declarations.
    source_file: $ => seq(
      optional($.import_clause),
      choice(
        $.module_declaration,
        seq($.private_declarations, $.module_declaration),
        $._expr,
      ),
    ),

    import_clause: $ => seq('import', sep1($.identifier, ','), 'in'),

    private_declarations: $ => seq('let', sep1($._declaration, ','), 'in'),

    module_declaration: $ => seq('module', optional(sep1($._declaration, ','))),

    // ------------------------------------------------------- declarations
    _declaration: $ => choice(
      $.binding,
      $.signature,
      $.type_declaration,
      $.alias_declaration,
    ),

    binding: $ => seq(field('name', $.identifier), '=', field('value', $._expr)),

    signature: $ => seq(field('name', $.identifier), ':', field('type', $._type)),

    type_declaration: $ => seq(
      'type',
      field('name', alias($.upper, $.type_identifier)),
      repeat(alias($.identifier, $.type_variable)),
      '=',
      sep1($.constructor_declaration, '|'),
    ),

    constructor_declaration: $ => seq(
      field('name', alias($.upper, $.constructor)),
      repeat($._type_atom),
    ),

    alias_declaration: $ => seq(
      'alias',
      field('name', alias($.upper, $.type_identifier)),
      repeat(alias($.identifier, $.type_variable)),
      '=',
      $._type,
    ),

    // ---------------------------------------------------------------- types
    _type: $ => choice($.function_type, $.type_application, $._type_atom),

    function_type: $ => prec.right(1, seq(
      choice($.type_application, $._type_atom),
      '->',
      $._type,
    )),

    type_application: $ => prec.left(2, seq(
      choice(alias($.upper, $.type_identifier), $.qualified_type),
      repeat1($._type_atom),
    )),

    _type_atom: $ => choice(
      alias($.upper, $.type_identifier),
      $.qualified_type,
      alias($.identifier, $.type_variable),
      alias('_', $.type_hole),
      $.tuple_type,
      $.paren_type,
    ),

    qualified_type: $ => seq(
      field('module', $.identifier),
      '.',
      field('name', alias($.upper, $.type_identifier)),
    ),

    tuple_type: $ => seq('[', $._type, repeat1(seq(',', $._type)), ']'),

    paren_type: $ => seq('(', $._type, ')'),

    // ----------------------------------------------------------------- exprs
    _expr: $ => choice(
      $.let_expr,
      $.lambda_arrow,
      $.operation,
      $.as_pattern,
      $._operand,
    ),

    let_expr: $ => seq('let', sep1($._declaration, ','), 'in', $._expr),

    // -------------------------------------------------------------- lambdas
    // Arrow form: `Some x -> body`; right-associative, so `x -> y -> z` is
    // `x -> (y -> z)`.
    lambda_arrow: $ => prec.right(0, seq(
      field('pattern', $._pattern),
      '->',
      field('body', $._expr),
    )),

    lambda_brace: $ => seq(choice('{', '{!'), sep1($.lambda_case, ','), '}'),

    // A case's pattern: a constructor applied to sub-patterns, an atom, either
    // one named with `as`.
    lambda_case: $ => prec.right(0, seq(
      field('pattern', $._pattern),
      '->',
      field('body', $._expr),
    )),

    _pattern: $ => choice($.as_pattern, $.application, $._atomic_expr),

    as_pattern: $ => seq(
      choice($.application, $._atomic_expr),
      'as',
      field('name', $.identifier),
    ),

    // ---------------------------------------------------------- operations
    // The four pipe and composition operators (not mixed in one chain: a
    // semantic rule, not checked here).
    operation: $ => prec.left(1, seq(
      $._operand,
      repeat1(seq(field('operator', choice('>', '<', '*>', '<*')), $._operand)),
    )),

    _operand: $ => choice($.application, $._atomic_expr),

    application: $ => prec.left(2, seq($._atomic_expr, repeat1($._atomic_expr))),

    // -------------------------------------------------------- atomic exprs
    _atomic_expr: $ => choice(
      $.qualified_name,
      $.qualified_constructor,
      alias($.upper, $.constructor),
      $.number,
      $.string,
      $.identifier,
      alias('_', $.wildcard),
      $.tuple,
      $.list,
      $.lambda_brace,
      $.paren_expr,
      $.annotation,
    ),

    paren_expr: $ => seq('(', $._expr, ')'),

    // (e : T)
    annotation: $ => seq('(', $._expr, ':', field('type', $._type), ')'),

    qualified_name: $ => seq(field('module', $.identifier), '.', field('name', $.identifier)),

    qualified_constructor: $ => seq(
      field('module', $.identifier),
      '.',
      field('name', alias($.upper, $.constructor)),
    ),

    // A tuple has two fields or more, separated by commas: [a, b].
    tuple: $ => seq('[', $._expr, repeat1(seq(',', $._expr)), ']'),

    // A list: [], [a], [a;], [a; b; …].
    list: $ => seq(
      '[',
      optional(seq($._expr, repeat(seq(';', $._expr)), optional(';'))),
      ']',
    ),

    // ------------------------------------------------------------ tokens
    // A value name may end in `!`, the mark of a partial binding.
    identifier: _ => /[a-z_][a-zA-Z0-9_]*!?/,

    // Types and constructors: an uppercase initial.
    upper: _ => /[A-Z][a-zA-Z0-9_]*/,

    // An optional minus sign glued to the digits; decimal with fraction and
    // exponent, hexadecimal, binary.
    number: _ => /-?(0x[0-9a-fA-F]+|0b[01]+|[0-9]+(\.[0-9]+)?([eE][+-]?[0-9]+)?)/,

    // Strings may span lines. "…" decodes escapes; '…' is raw.
    string: $ => choice(
      seq(
        '"',
        repeat(choice(
          alias(token.immediate(prec(1, /[^"\\]+/)), $.string_content),
          $.escape_sequence,
        )),
        token.immediate('"'),
      ),
      token(seq("'", /[^']*/, "'")),
    ),

    escape_sequence: _ => token.immediate(seq(
      '\\',
      choice(/[ntr\\"]/, /u[0-9a-fA-F]{1,6}/),
    )),

    comment: _ => token(seq('--', /.*/)),
  },
});
