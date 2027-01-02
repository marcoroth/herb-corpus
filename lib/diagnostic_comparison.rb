# frozen_string_literal: true

require "erb"

# Compares the diagnostics of two measurement runs, one template at a time, so that
# a changed count can be traced to the lines that caused it.
class DiagnosticComparison
  Entry = Struct.new(:file, :name, :line, :column, :message, :previous_message, keyword_init: true) do
    def app = file.split("/").first
    def location = [file, line, column].compact.join(":")
    def position = [line.to_i, column.to_i]
  end

  KINDS = %i[gained lost reworded].freeze
  SAMPLE_SIZE = 25
  MAX_SOURCE_LENGTH = 140
  MAX_MESSAGE_LENGTH = 300
  REPOSITORY = "https://github.com/marcoroth/herb-corpus"

  attr_reader :gained, :lost, :reworded

  def initialize(before, after)
    @corpus = after["corpus"]
    @commit = after["corpus_commit"] || "main"
    @gained = []
    @lost = []
    @reworded = []

    return unless before.key?("diagnostics") && after.key?("diagnostics")

    compare(before["diagnostics"], after["diagnostics"])
  end

  def empty? = KINDS.all? { |kind| public_send(kind).empty? }

  def lists
    changed = (gained + lost).group_by(&:name).sort_by { |name, entries| [-entries.size, name] }.map(&:first)
    rephrased = reworded.group_by(&:name).sort_by { |name, entries| [-entries.size, name] }.map(&:first)

    (changed.product(%i[gained lost]) + rephrased.product(%i[reworded]))
      .map { |name, kind| [kind, name, public_send(kind).select { |entry| entry.name == name }] }
      .reject { |_, _, entries| entries.empty? }
  end

  def sample(entries, limit = SAMPLE_SIZE)
    entries.group_by(&:app)
           .values
           .flat_map { |group| group.each_with_index.to_a }
           .sort_by.with_index { |(_, turn), index| [turn, index] }
           .first(limit)
           .map(&:first)
           .sort_by { |entry| [entry.file, entry.position] }
  end

  def markdown_entry(entry)
    parts = ["- #{markdown_location(entry)}"]

    if entry.previous_message
      parts << "Before: #{format_message(entry.previous_message)}"
      parts << "After: #{format_message(entry.message)}"
    else
      parts << format_message(entry.message)
    end

    source = source_line(entry)
    parts << "<code>#{escape(source)}</code>" unless source.empty?

    parts.join("<br>")
  end

  def shorten(message)
    text = message.to_s.gsub(/\s+/, " ").strip

    text.length > MAX_MESSAGE_LENGTH ? "#{text[0, MAX_MESSAGE_LENGTH]}…" : text
  end

  private

  def compare(before, after)
    (before.keys | after.keys).sort.each do |file|
      old = entries_for(file, before[file])
      new = entries_for(file, after[file])

      pair(old, new) { |entry| [entry.name, entry.position, entry.message] }

      pair(old, new) { |entry| [entry.name, entry.position] }.each do |previous, entry|
        entry.previous_message = previous.message
        @reworded << entry
      end

      @lost.concat(old)
      @gained.concat(new)
    end
  end

  def entries_for(file, diagnostics)
    Array(diagnostics).map { |diagnostic| Entry.new(file: file, **diagnostic.transform_keys(&:to_sym)) }
  end

  def pair(old, new, &key)
    candidates = old.group_by(&key)

    pairs = new.filter_map do |entry|
      match = candidates[key.call(entry)]&.shift

      [match, entry] if match
    end

    matched = pairs.flatten(1).to_h { |entry| [entry.object_id, true] }

    [old, new].each { |list| list.reject! { |entry| matched.key?(entry.object_id) } }

    pairs
  end

  def markdown_location(entry)
    path = entry.file.split("/").map { |segment| ERB::Util.url_encode(segment) }.join("/")
    url = "#{REPOSITORY}/blob/#{@commit}/erb/#{path}"
    url += "?plain=1#L#{entry.line}" if entry.line

    "[#{escape([entry.file, entry.line].compact.join(":"))}](#{url})"
  end

  def format_message(message)
    shorten(message).split(/`([^`]+)`/)
                    .each_with_index
                    .map { |part, index| index.odd? ? "<code>#{escape(part)}</code>" : escape(part) }
                    .join
  end

  def source_line(entry)
    path = File.join(@corpus.to_s, entry.file)

    return "" unless entry.line && File.file?(path)

    line = File.foreach(path, chomp: true, encoding: "UTF-8").first(entry.line)[entry.line - 1].to_s.scrub
    start = line.length > MAX_SOURCE_LENGTH ? [entry.column.to_i - 20, 0].max : 0
    excerpt = line[start, MAX_SOURCE_LENGTH].to_s.strip

    return "" if excerpt.empty?

    "#{"…" if start.positive?}#{excerpt}#{"…" if start + MAX_SOURCE_LENGTH < line.length}"
  end

  def escape(text) = text.gsub(/[&<>|\\`*_\[\]~@#]/) { |character| "&##{character.ord};" }
end
